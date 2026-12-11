import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { getStripe } from "@/lib/stripe";
import { NOELIA_PLAN, NOELIA_PLAN_BILLING, noeliaPriceId } from "@/lib/pricing";

export const runtime = "nodejs";

// Creates a Stripe Checkout session for the one paid plan ("Noelia", €49).
// The amount and currency (EUR) come from the Stripe price in
// STRIPE_NOELIA_49_PRICE_ID — nothing is converted or symbol-swapped here.
// Self-disables (503 + offline flag) until STRIPE_SECRET_KEY and that price ID
// are configured; the pricing page then shows "Coming soon".
// The retired Bronze–Platinum tiers can no longer be bought; any request body
// is ignored.
export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const priceId = noeliaPriceId();
  if (!process.env.STRIPE_SECRET_KEY || !priceId) {
    return NextResponse.json({ offline: true }, { status: 503 });
  }

  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`;

  const metadata = { user_id: user.id, plan: NOELIA_PLAN.id };
  const common = {
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: user.email ?? undefined,
    client_reference_id: user.id,
    metadata,
    success_url: `${origin}/pricing?upgraded=1`,
    cancel_url: `${origin}/pricing`,
    allow_promotion_codes: true,
  };

  // NOELIA_PLAN_BILLING (src/lib/pricing.ts) decides monthly vs one-off.
  const session = await getStripe().checkout.sessions.create(
    NOELIA_PLAN_BILLING === "monthly"
      ? { ...common, mode: "subscription", subscription_data: { metadata } }
      : { ...common, mode: "payment", payment_intent_data: { metadata } },
  );

  return NextResponse.json({ url: session.url });
}
