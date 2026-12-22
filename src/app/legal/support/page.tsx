import Link from "next/link";
import { pageMetadata } from "@/lib/page-metadata";

export const metadata = pageMetadata({
  title: "Help & support",
  description:
    "Get help with Noelia: contact support, fix sign-in and loading problems, and export or delete your data.",
  path: "/legal/support",
});

// Support page for the App Store / Google Play listings (their "Support URL"
// must reach a page with a way to contact us). Public: everything under /legal/
// is allowed signed-out by src/middleware.ts.
export default function SupportPage() {
  return (
    <article className="mx-auto max-w-prose space-y-5 pb-10 text-sm leading-relaxed text-ink-700">
      <div>
        <Link href="/" className="text-sm text-brand-500">← Home</Link>
        <h1 className="mt-1 text-2xl font-bold text-ink-900">LearnNoelia support</h1>
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-ink-900">Contact us</h2>
        <p>
          Email <a className="underline" href="mailto:support@learnnoelia.com?subject=LearnNoelia%20support">support@learnnoelia.com</a> with
          a short description of the problem, the device you are using (iPhone, iPad, Android or a
          web browser) and the email address on your account. Please never send your password.
        </p>
        <p>
          For privacy questions or data requests, email <a className="underline" href="mailto:privacy@learnnoelia.com">privacy@learnnoelia.com</a>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-ink-900">Signing in</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>The same account works in the app and on learnnoelia.com.</li>
          <li>On the sign-in screen you can ask for a one-time sign-in link by email, or choose <strong>Use a password instead</strong>.</li>
          <li>If a sign-in email does not arrive within a few minutes, check your spam folder, then write to us.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-ink-900">If the app will not load</h2>
        <p>
          LearnNoelia needs an internet connection. If you see the “Let’s get you reconnected” screen,
          check Wi-Fi or mobile data and tap <strong>Try again</strong>. Your saved progress stays in your account.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-ink-900">Your data</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Export your data or delete your account from Settings after signing in.</li>
          <li>You can also <Link href="/legal/delete-account" className="underline">request account deletion on the web</Link>.</li>
          <li>Read the <Link href="/legal/privacy" className="underline">Privacy Policy</Link> and <Link href="/legal/terms" className="underline">Terms of Service</Link>.</li>
        </ul>
      </section>

      <p>
        If a school manages your account, your teacher or school administrator can help first,
        and can contact us on your behalf.
      </p>
    </article>
  );
}
