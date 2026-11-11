import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updates: [] as Array<{ plan: string; column: string; value: string }>,
  rpcs: [] as string[],
  updateError: null as { message: string } | null,
  event: { type: "", data: { object: {} } } as {
    type: string;
    data: { object: Record<string, unknown> };
  },
  customer: { deleted: false, email: "user@example.com" } as {
    deleted: boolean;
    email?: string;
  }
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "stripe-signature": "sig" })
}));

vi.mock("@/lib/env", () => ({ env: { stripeWebhookSecret: "whsec_test" } }));

vi.mock("@/lib/stripe", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: () => mocks.event },
    customers: { retrieve: async () => mocks.customer }
  })
}));

vi.mock("@/lib/supabase-service", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: (payload: { plan: string }) => ({
        eq: async (column: string, value: string) => {
          mocks.updates.push({ plan: payload.plan, column, value });
          return { error: mocks.updateError };
        }
      })
    }),
    rpc: async (_name: string, args: { promo_code_input: string }) => {
      mocks.rpcs.push(args.promo_code_input);
      return { error: null };
    }
  })
}));

import { POST } from "./route";

const request = () =>
  new Request("http://localhost/api/stripe/webhook", { method: "POST", body: "{}" });

const checkout = (paymentStatus: string) => {
  mocks.event = {
    type: "checkout.session.completed",
    data: {
      object: {
        payment_status: paymentStatus,
        metadata: { userId: "user-1", promoCode: "PROMO10" }
      }
    }
  };
};

const subscription = (type: string, status: string) => {
  mocks.event = { type, data: { object: { customer: "cus_1", status } } };
};

beforeEach(() => {
  mocks.updates.length = 0;
  mocks.rpcs.length = 0;
  mocks.updateError = null;
  mocks.customer = { deleted: false, email: "user@example.com" };
});

describe("stripe webhook entitlements", () => {
  it("does not grant Pro for a session that has not been paid", async () => {
    checkout("unpaid");

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.updates).toEqual([]);
    expect(mocks.rpcs).toEqual([]);
  });

  it("grants Pro and counts the promo once the session is paid", async () => {
    checkout("paid");

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.updates).toEqual([{ plan: "pro", column: "id", value: "user-1" }]);
    expect(mocks.rpcs).toEqual(["PROMO10"]);
  });

  it("grants Pro when an async payment succeeds later", async () => {
    checkout("paid");
    mocks.event.type = "checkout.session.async_payment_succeeded";

    await POST(request());

    expect(mocks.updates).toEqual([{ plan: "pro", column: "id", value: "user-1" }]);
  });

  it("downgrades to free when the subscription is deleted", async () => {
    subscription("customer.subscription.deleted", "canceled");

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.updates).toEqual([{ plan: "free", column: "email", value: "user@example.com" }]);
  });

  it("downgrades to free when an update reports a non-paying status", async () => {
    subscription("customer.subscription.updated", "past_due");

    await POST(request());

    expect(mocks.updates).toEqual([{ plan: "free", column: "email", value: "user@example.com" }]);
  });

  it("keeps Pro while the subscription is active", async () => {
    subscription("customer.subscription.updated", "active");

    await POST(request());

    expect(mocks.updates).toEqual([{ plan: "pro", column: "email", value: "user@example.com" }]);
  });

  it("asks Stripe to retry when the plan write fails", async () => {
    checkout("paid");
    mocks.updateError = { message: "db down" };

    const response = await POST(request());

    expect(response.status).toBe(500);
  });

  it("does not loop forever on a deleted Stripe customer", async () => {
    subscription("customer.subscription.deleted", "canceled");
    mocks.customer = { deleted: true };

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.updates).toEqual([]);
  });
});