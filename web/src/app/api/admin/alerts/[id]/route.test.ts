import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  role: "user" as string,
  updates: [] as Array<{ id: string; resolved: boolean }>,
  updateError: null as { message: string } | null
}));

vi.mock("@/lib/supabase-server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: mocks.user } }) },
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { role: mocks.role } })
        })
      })
    })
  })
}));

vi.mock("@/lib/supabase-service", () => ({
  createServiceClient: () => ({
    from: () => ({
      update: (payload: { resolved: boolean }) => ({
        eq: async (_column: string, id: string) => {
          mocks.updates.push({ id, resolved: payload.resolved });
          return { error: mocks.updateError };
        }
      })
    })
  })
}));

import { PATCH } from "./route";

const request = (body: unknown) =>
  new Request("http://localhost/api/admin/alerts/alert-1", {
    method: "PATCH",
    body: JSON.stringify(body)
  });

const params = Promise.resolve({ id: "alert-1" });

describe("PATCH /api/admin/alerts/[id]", () => {
  beforeEach(() => {
    mocks.user = { id: "user-1" };
    mocks.role = "admin";
    mocks.updates = [];
    mocks.updateError = null;
  });

  it("rejects anonymous callers without touching the database", async () => {
    mocks.user = null;
    const res = await PATCH(request({ resolved: true }), { params });
    expect(res.status).toBe(403);
    expect(mocks.updates).toEqual([]);
  });

  it("rejects signed-in non-admins", async () => {
    mocks.role = "user";
    const res = await PATCH(request({ resolved: true }), { params });
    expect(res.status).toBe(403);
    expect(mocks.updates).toEqual([]);
  });

  it("rejects a payload that is not a boolean resolved flag", async () => {
    for (const body of [{}, { resolved: "yes" }, { resolved: 1 }, null]) {
      const res = await PATCH(request(body), { params });
      expect(res.status).toBe(400);
    }
    expect(mocks.updates).toEqual([]);
  });

  it("persists the flag for the requested alert", async () => {
    const res = await PATCH(request({ resolved: true }), { params });
    expect(res.status).toBe(200);
    expect(mocks.updates).toEqual([{ id: "alert-1", resolved: true }]);

    await PATCH(request({ resolved: false }), { params });
    expect(mocks.updates[1]).toEqual({ id: "alert-1", resolved: false });
  });

  it("reports a database failure instead of claiming success", async () => {
    mocks.updateError = { message: "permission denied" };
    const res = await PATCH(request({ resolved: true }), { params });
    expect(res.status).toBe(503);
  });
});
