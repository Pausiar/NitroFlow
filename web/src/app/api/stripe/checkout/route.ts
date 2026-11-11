import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase-server";
import { createServiceClient } from "@/lib/supabase-service";
import { env } from "@/lib/env";
import { getStripe } from "@/lib/stripe";
import type Stripe from "stripe";

const bodySchema = z.object({
  promoCode: z.string().nullable().optional(),
  // The terms/privacy checkbox is mandatory before a subscription can start.
  termsAccepted: z.literal(true)
});

export async function POST(request: Request) {
  if (!env.stripeProPriceId) {
    return NextResponse.json({ error: "Checkout no configurado" }, { status: 503 });
  }

  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return NextResponse.json({ error: "Servicio no disponible" }, { status: 503 });
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  let stripePromotionCodeId: string | undefined;
  let normalizedPromoCode: string | undefined;

  const rawPromo = parsed.data.promoCode?.trim().toUpperCase();
  if (rawPromo) {
    // promo_codes is admin-read under RLS, so the user-scoped client always
    // returns null here and every valid code was rejected at checkout.
    const { data: promo } = await createServiceClient()
      .from("promo_codes")
      .select("code, active, stripe_promotion_code_id")
      .eq("code", rawPromo)
      .single();

    if (!promo || !promo.active) {
      return NextResponse.json({ error: "Código promocional inválido" }, { status: 400 });
    }

    normalizedPromoCode = promo.code;
    stripePromotionCodeId = promo.stripe_promotion_code_id || undefined;
  }

  let session: Stripe.Checkout.Session;
  try {
    const stripe = getStripe();
    session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: env.stripeProPriceId, quantity: 1 }],
      customer_email: user.email,
      success_url: `${env.appUrl}/dashboard?paid=1`,
      cancel_url: `${env.appUrl}/?canceled=1`,
      allow_promotion_codes: true,
      discounts: stripePromotionCodeId ? [{ promotion_code: stripePromotionCodeId }] : undefined,
      locale: "es",
      metadata: {
        userId: user.id,
        promoCode: normalizedPromoCode || "",
        termsAccepted: "true",
        termsAcceptedAt: new Date().toISOString()
      }
    });
  } catch {
    return NextResponse.json({ error: "No se pudo iniciar el checkout" }, { status: 503 });
  }

  return NextResponse.json({ url: session.url });
}
