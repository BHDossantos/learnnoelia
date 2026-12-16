import Link from "next/link";
import { TUTORING } from "@/lib/pricing";

// Plain answers to the questions people ask before they sign up. Reviews of
// the big learning apps keep coming back to the same worries (surprise charges,
// not knowing what is free, not being able to reach anyone), so the pricing
// page answers them up front. Native <details> keeps it accessible with no JS,
// and the FAQPage JSON-LD lets search engines show the answers directly.

type Faq = {
  q: string;
  a: string;
  links?: { href: string; label: string }[];
};

const FAQS: Faq[] = [
  {
    q: "Is Noelia really free to start?",
    a: "Yes. The free Explorer plan lets you follow one track at a time with a few lessons a day, in any language or subject. No credit card is needed to sign up.",
  },
  {
    q: "What can I learn?",
    a: "170+ courses across seven areas: six world languages (Spanish, French, Italian, Portuguese, English and German, from A1 to C1), plus math, science, technology, business, the humanities and the arts.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes. Noelia runs in any modern browser on a phone, tablet or computer, and you can add it to your home screen. The same account works everywhere, so your progress comes with you.",
  },
  {
    q: "How do live tutor minutes work?",
    a: `Live tutors are paid by the minute, and prepaid bundles lower the price per minute. Your first ${TUTORING.freeIntroMinutes} minutes are free.`,
  },
  {
    q: "Do schools and nonprofits get a discount?",
    a: "Yes. Title I and low-income schools save 40% and nonprofits save 30%. You can also pilot one classroom free for a term.",
  },
  {
    q: "How do I get help or delete my account?",
    a: "Email support@learnnoelia.com with a short note about the problem. You can export your data or delete your account from Settings, or ask for deletion on the web.",
    links: [
      { href: "/legal/support", label: "Support page" },
      { href: "/legal/delete-account", label: "Delete my account" },
    ],
  },
];

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export function PricingFaq() {
  return (
    <section className="mx-auto max-w-3xl space-y-6" aria-labelledby="pricing-faq">
      <h2 id="pricing-faq" className="text-center text-2xl font-bold">
        Questions, answered
      </h2>
      <div className="space-y-3">
        {FAQS.map((f) => (
          <details key={f.q} className="card group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">
              <span>{f.q}</span>
              <span aria-hidden className="inline-block text-xl leading-none text-brand-500 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm text-ink-500 dark:text-white/70">{f.a}</p>
            {f.links && (
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {f.links.map((l) => (
                  <Link key={l.href} href={l.href} className="text-brand-600 underline underline-offset-2">
                    {l.label} →
                  </Link>
                ))}
              </p>
            )}
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSON_LD).replace(/</g, "\\u003c") }}
      />
    </section>
  );
}
