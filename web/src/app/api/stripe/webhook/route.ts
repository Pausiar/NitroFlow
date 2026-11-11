import { headers } from "next/headers";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { env } from "@/lib/env";
import { getStripe } from "@/lib/stripe";
import { createServiceClient } from "@/lib/supabase-service";

type Plan = "free" | "pro";

// Subscription events carry no userId. profiles.email is unique and checkout
// sets customer_email, so the customer email also resolves subscriptions that
// were created before this handler existed.
async function applySubscriptionPlan(
  subscription: Stripe.Subscription,
  plan: Plan
): Promise<string | null> {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  let customer: Stripe.Customer | Stripe.DeletedCustomer;
  try {
    customer = await getStripe().customers.retrieve(customerId);
  } catch (error) {
    return error instanceof Error ? error.message : "No se pudo leer el cliente de Stripe";
  }

  // A deleted customer can never be resolved, so asking Stripe to retry loops forever.
  if (customer.deleted) return null;
  if (!customer.email) return "El cliente de Stripe no tiene email";

  const { error } = await createServiceClient()
    .from("profiles")
    .update({ plan })
    .eq("email", customer.email);

  return error?.message ?? null;
}

export async function POST(request: Request) {
  if (!env.stripeWebhookSecret) {
    return NextResponse.json({ error: "Webhook no configurado" }, { status: 503 });
  }

  const body = await request.text();
  const signature = (await headers()).get("stripe-signature");

  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, env.stripeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let failure: string | null = null;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      // Async methods (SEPA, US bank transfer) complete the session before the
      // money moves, so an unpaid session must not grant Pro.
      if (session.payment_status !== "paid") break;

      const userId = session.metadata?.userId;
      if (!userId) break;

      const supabase = createServiceClient();
      const { error } = await supabase.from("profiles").update({ plan: "pro" }).eq("id", userId);
      if (error) {
        failure = error.message;
        break;
      }

      const promoCode = session.metadata?.promoCode;
      if (promoCode) {
        // Best effort: a retry after a partial failure would double-count uses.
        await supabase.rpc("increment_promo_usage", { promo_code_input: promoCode });
      }
      break;
    }

    case "customer.subscription.updated": {
      const subscription = event.data.object as Stripe.Subscription;
      const plan: Plan =
        subscription.status === "active" || subscription.status === "trialing" ? "pro" : "free";
      failure = await applySubscriptionPlan(subscription, plan);
      break;
    }

    case "customer.subscription.deleted": {
      failure = await applySubscriptionPlan(event.data.object as Stripe.Subscription, "free");
      break;
    }
  }

  if (failure) {
    // 500 makes Stripe retry. Returning 200 here would silently drop the change.
    return NextResponse.json({ error: failure }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}