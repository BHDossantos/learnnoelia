# Noelia — Pricing & Packaging

## Current model (what `/pricing` sells)

Two options. Nothing else is on sale to individual learners.

| | **Free** | **Noelia** |
|---|---|---|
| **Price** | €0 | **€49 / month** (EUR) — see *Assumption* below |
| Every course and lesson, reviews, progress tracking | ✅ | ✅ |
| Coach chat messages | 20 a day | 60 an hour |
| Roleplay replies | 20 a day | 60 an hour |
| Translations | 30 a day | 120 an hour |

- **The only difference between Free and Noelia is the AI limits above.** They
  are enforced server-side in `/api/coach`, `/api/roleplay` and
  `/api/translate`, and all live in one config: `AI_LIMITS` in
  `src/lib/plan-limits.ts`. The pricing page generates its feature lines from
  that config, so the page cannot promise more than the server enforces.
- A user is on **Noelia** when their `subscriptions` row has status `active` or
  `trialing` (written only by the Stripe webhook). Legacy Bronze–Platinum
  subscribers, if any exist, count as Noelia. Any read error falls back to Free.
- Windows are fixed: a "day" starts at the first use and lasts 24 hours; an
  "hour" likewise.
- Not offered (removed from the page because no code delivers them): free
  trials, student discounts, offline lessons, certificates, family profiles,
  priority support, included tutor minutes, "unlimited" coach.

### Checkout

- One Stripe price, in EUR, in the env var **`STRIPE_NOELIA_49_PRICE_ID`**,
  plus the existing `STRIPE_SECRET_KEY`. Without both, the plan shows
  **"Coming soon"** and `/api/stripe/checkout` returns `503 {offline:true}`.
- The amount and currency come from the Stripe price itself. There is no
  currency detection or symbol swapping any more; the page always shows €.
- Checkout metadata: `{ user_id, plan: "noelia" }`.

### Assumption — monthly vs one-off

The owner's price is €49. Whether that is **per month** or **one-off** has not
been confirmed. The code assumes **monthly**. To switch, change one constant:

```ts
// src/lib/pricing.ts
export const NOELIA_PLAN_BILLING: NoeliaBilling = "monthly"; // or "one_time"
```

`"one_time"` makes checkout use Stripe `payment` mode, makes the webhook record a
paid one-off purchase as an `active` row with no end date, and labels the price
"€49 one-time". The Stripe price behind `STRIPE_NOELIA_49_PRICE_ID` must match
(recurring monthly price vs one-time price).

### Schools

No school price is published. The page has a separate "Schools & teams" card
that asks schools to email support for a quote. There is no school billing in
the app.

### Known gaps

- No self-serve cancel or billing portal: the page points to
  support@learnnoelia.com. Cancellations must be done in the Stripe dashboard
  until a customer portal is added.
- Live tutoring checkout is disabled (`/api/tutor-sessions/start` returns 503),
  so no tutoring prices are shown.

---

## Retired: Bronze / Silver / Gold / Platinum ladder (no longer sold)

Everything below is the earlier proposal, kept for reference only. It is **not
rendered** on `/pricing` and **cannot be bought**: `/api/stripe/checkout` only
sells the Noelia plan. The display data (`TIERS`, `TUTORING`, `SCHOOL_PLANS`)
is still in `src/lib/pricing.ts` so the change is cheap to reverse. Its USD
prices, trial, student discount, offline lessons and per-tier perks were never
enforced by code.


Three revenue lines: **(A) Consumer subscriptions**, **(B) Live tutoring**, and
**(C) Schools / institutions**. Prices are in USD. Annual billing ≈ 2 months
free. All figures are launch targets — tune with real conversion data.

Design principles:
- **Self-study is cheap; assistance is the upsell.** The "coach" features
  (conversational coach, system roleplay, word-by-word pronunciation scoring,
  instant grading, real-time translate) run on the Claude API and carry real
  per-use cost — so they sit above the self-study tier and have fair-use caps.
- **Human time is metered.** Live tutoring is à-la-carte or bundled minutes with
  a marketplace take rate; it never gets "unlimited."
- **Content is owned/openly-licensed → ~zero marginal cost**, so self-study can
  be priced aggressively to win users, then expanded to assistance + humans.

---

## A) Consumer subscriptions — Free + Bronze / Silver / Gold / Platinum

| | **Free**<br>Explorer | **Bronze**<br>Self-Study | **Silver**<br>Coached | **Gold**<br>Accelerate | **Platinum**<br>Mastery |
|---|---|---|---|---|---|
| **Monthly** | $0 | **$8.99** | **$16.99** | **$34.99** | **$79.99** |
| **Annual** (save) | $0 | **$79** (‑27%) | **$149** (‑27%) | **$299** (‑29%) | **$699** (‑27%) |
| Full course catalog (all 159 courses, 6 languages, 5 schools) | 1 track, 3 lessons/day | ✅ unlimited | ✅ | ✅ | ✅ |
| Spaced-repetition reviews, streaks, progress | limited | ✅ | ✅ | ✅ | ✅ |
| Offline lessons, no ads | — | ✅ | ✅ | ✅ | ✅ |
| **Coach assistance** (chat coach, hints, explanations) | — | — | ✅ ~50 msgs/day | ✅ ~200/day | ✅ unlimited* |
| **System roleplay** (scenario practice) | — | — | ✅ | ✅ | ✅ |
| **Pronunciation scoring** (word-by-word) | — | — | ✅ | ✅ | ✅ |
| **Instant grading** (writing/assignments) | — | — | ✅ | ✅ | ✅ |
| **Real-time translate** (voice + text) | — | — | ✅ | ✅ | ✅ |
| Certificates of completion | — | — | — | ✅ | ✅ verified |
| **Live tutoring credits included** | — | — | — | **60 min/mo** | **240 min/mo** |
| Family profiles | — | 1 | 1 | up to 3 | up to 6 |
| Priority support / early features | — | — | — | ✅ | ✅ + 1:1 onboarding |

\* "Unlimited" = generous fair-use; abuse soft-throttles rather than bills.

**Why these numbers**
- **Bronze $8.99** is the "just use the app" tier you asked for — everything to
  learn, no assistance. It sits right at Duolingo Super (~$7–13) but offers far
  more (languages **and** math/science/tech/business), so it's an easy yes.
- **Silver $16.99** is the flagship: it turns on the assistance layer. Priced
  below Duolingo Max (~$30) and Babbel bundles while doing more.
- **Gold $34.99** adds *human* minutes + certificates — competes with
  self-study + a little tutoring elsewhere, bundled cheaper.
- **Platinum $79.99** is for serious learners / exam candidates: heavy tutoring
  allotment + unlimited assistance. High-margin flagship.

**Trials & discounts**: 7-day free trial on Silver+; **students −30%**;
occasional annual promos. Downgrades keep access to end of period.

**Unit economics note**: assistance cost is bounded by the per-tier daily caps;
at these caps, gross margin stays healthy even before volume discounts on API.

---

## B) Live tutoring (à-la-carte, stacks on any plan)

Real humans over live video (LiveKit). Gold/Platinum include monthly minutes;
everyone can buy more.

| Option | Price | Effective /min |
|---|---|---|
| **Instant connect — standard tutor** | $1.25/min ($75/hr) | 1.25 |
| **Instant connect — expert / certified** | $1.75/min ($105/hr) | 1.75 |
| **Bundle — 60 min** | $59 | 0.98 |
| **Bundle — 180 min** | $149 | 0.83 |
| **Bundle — 600 min** | $429 | 0.72 |
| **Group / class session** (per seat, ≤6) | $12/seat/hr | — |
| First session (new users) | **10 min free** | — |

- **Tutor payout ≈ 70%**, platform keeps ≈ 30% (covers LiveKit + ops + margin).
- Bundle credits expire 12 months; included plan minutes expire monthly.
- Booking: instant "connect now" or scheduled; cancellation ≥2h = free.

---

## C) Schools & institutions (annual, B2B)

| | **Classroom** | **School** (per-student) | **District / Enterprise** |
|---|---|---|---|
| **Price** | **$499/yr** flat | **$15/student/yr** (volume tiers below) | **Custom** |
| Best for | one teacher / tutor / microschool | a whole school | multi-school / district |
| Students | up to 40 | 50+ (min) | unlimited |
| Teacher dashboards, rostering | ✅ | ✅ | ✅ |
| Assignments + **auto-grading** | ✅ | ✅ | ✅ |
| **Live class meetings** (video) | 1 room | ✅ | ✅ |
| Family / parent visibility | ✅ | ✅ | ✅ |
| Standards-alignment reporting (CEFR / Common Core) | basic | ✅ | ✅ advanced |
| Admin console, bulk provisioning | — | ✅ | ✅ |
| **SSO** (Google / Clever / SAML), SIS/LMS integration | — | add-on | ✅ |
| Dedicated success manager, SLA | — | — | ✅ |

**Per-student volume tiers (School):**

| Students | Price / student / yr |
|---|---|
| 50–99 | $15 |
| 100–499 | $12 |
| 500–999 | $9 |
| 1,000+ | $7 |

**Institutional add-ons**
- **Coach assistance for students**: +$5/student/yr (the AI layer, with
  classroom-safe guardrails). Optional — many schools start without it.
- **Live-tutoring pool**: à-la-carte at the rates in section B, centrally billed.
- **Verified certificates**: included in Enterprise; +$2/student/yr otherwise.

**Discounts**: Title I / low-income schools −40%; nonprofits −30%; multi-year
prepay −10%; pilot classrooms free for one term.

---

## Rollout notes

1. **Assistance tiers depend on `ANTHROPIC_API_KEY`.** Until it's set, Silver+
   assistance features show the graceful "offline" banners already built; sell
   Silver+ as "launching soon" or keep Bronze as the paid entry until the key is
   in. (This is the deferred key you mentioned.)
2. Stripe is already integrated (checkout + webhook fulfillment). This proposal
   maps to Stripe **Products** = tiers, **Prices** = monthly/annual, plus
   metered **usage** for tutoring minutes.
3. Recommended launch order: Bronze + Silver first (simple), add Gold/Platinum
   once tutoring supply exists, then open Schools with the Classroom plan.
