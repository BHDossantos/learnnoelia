import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { NoeliaCheckoutButton } from "./NoeliaCheckoutButton";
import { NOELIA_PLAN, noeliaCheckoutLive, noeliaPriceLabel } from "@/lib/pricing";
import { getUserPlan, planFeatureLines, type PlanId } from "@/lib/plan-limits";

export const metadata = { title: "Pricing" };
export const dynamic = "force-dynamic";

// Two options only: Free and the €49 Noelia plan. Every line on this page is
// either a price or a limit the server enforces (src/lib/plan-limits.ts).
// The old Bronze–Platinum ladder, tutor bundles and priced school plans are
// retired — see docs/PRICING.md.
export default async function PricingPage(props: {
  searchParams: Promise<{ upgraded?: string }>;
}) {
  const { upgraded } = await props.searchParams;
  const live = noeliaCheckoutLive();
  const price = noeliaPriceLabel();

  let signedIn = false;
  let plan: PlanId = "free";
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
      const supabase = await supabaseServer();
      const { data: { user } } = await supabase.auth.getUser();
      signedIn = !!user;
      if (user) plan = await getUserPlan(supabase, user.id);
    }
  } catch {
    // Signed-out or table not migrated — render the public page.
  }

  return (
    <div className="mx-auto max-w-4xl space-y-12 pb-10 pt-6">
      <header className="text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">Simple pricing</h1>
        <p className="mx-auto mt-2 max-w-xl text-ink-500">
          Start free. Choose {NOELIA_PLAN.name} when you want more time with the AI coach,
          roleplay and translation.
        </p>
      </header>

      {upgraded && (
        <p className="card border-green-200 bg-green-50 text-center text-sm text-green-700">
          🎉 You&apos;re in! Your plan is being activated — it can take a few seconds to show.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        {/* Free */}
        <div className="card flex flex-col">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Free</p>
          <p className="mt-3">
            <span className="text-3xl font-extrabold">€0</span>
          </p>
          <p className="mt-1 text-sm text-ink-500">No card needed.</p>
          <ul className="mt-4 flex-1 space-y-1.5 text-sm">
            {planFeatureLines("free").map((f) => (
              <li key={f} className="flex gap-1.5">
                <span className="text-brand-500">✓</span>
                <span className="text-ink-700 dark:text-white/80">{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            {signedIn ? (
              plan === "free" && (
                <span className="btn-ghost block w-full cursor-default text-center text-sm">✓ Your plan</span>
              )
            ) : (
              <Link href="/sign-in" className="btn-primary block w-full text-center text-sm">Start free</Link>
            )}
          </div>
        </div>

        {/* Noelia — the one paid plan */}
        <div className="card flex flex-col border-brand-500/50 shadow-lg ring-1 ring-brand-500/20">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">{NOELIA_PLAN.name}</p>
          <p className="mt-3">
            <span className="text-3xl font-extrabold">{price.amount}</span>
            <span className="text-sm font-medium text-ink-500"> {price.suffix}</span>
          </p>
          <p className="mt-1 text-sm text-ink-500">Charged in euros (EUR).</p>
          <p className="mt-4 text-xs font-semibold text-ink-500">Everything in Free, with higher AI limits:</p>
          <ul className="mt-2 flex-1 space-y-1.5 text-sm">
            {planFeatureLines("noelia").map((f) => (
              <li key={f} className="flex gap-1.5">
                <span className="text-brand-500">✓</span>
                <span className="text-ink-700 dark:text-white/80">{f}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            {plan === "noelia" ? (
              <span className="btn-ghost block w-full cursor-default text-center text-sm">✓ Your plan</span>
            ) : live ? (
              <NoeliaCheckoutButton signedIn={signedIn} />
            ) : (
              <span className="btn-ghost block w-full cursor-default text-center text-sm opacity-80">
                Coming soon
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Schools — separate from the consumer plans, no price promised here */}
      <section className="mx-auto max-w-2xl">
        <div className="card text-center">
          <h2 className="text-lg font-bold">Schools &amp; teams</h2>
          <p className="mt-1 text-sm text-ink-500">
            School and district billing is quoted separately — the plans above are for individual learners.
          </p>
          <a
            href="mailto:support@learnnoelia.com?subject=School%20or%20team%20plan"
            className="btn-ghost mt-3 inline-block text-sm"
          >
            Contact us
          </a>
        </div>
      </section>

      <p className="text-center text-xs text-ink-500">
        Prices in euros (EUR). Limits are per account. Billing questions or cancellations:{" "}
        <a href="mailto:support@learnnoelia.com?subject=Billing" className="underline">support@learnnoelia.com</a>.
      </p>
    </div>
  );
}
