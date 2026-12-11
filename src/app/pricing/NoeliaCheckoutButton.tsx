"use client";
import { useState } from "react";

// Starts Stripe Checkout for the €49 Noelia plan. Rendered only when checkout
// is live (STRIPE_SECRET_KEY + STRIPE_NOELIA_49_PRICE_ID); otherwise the page
// shows "Coming soon". `web-only` hides it inside the native app shell.
export function NoeliaCheckoutButton({ signedIn }: { signedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subscribe() {
    if (!signedIn) {
      window.location.href = "/sign-in?redirectTo=/pricing";
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        window.location.href = "/sign-in?redirectTo=/pricing";
        return;
      }
      if (!res.ok || !data.url) {
        setError(data.offline ? "Checkout isn't live yet — try again soon." : "Could not start checkout — try again.");
        return;
      }
      window.location.href = data.url;
    } catch {
      setError("Could not start checkout — try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="web-only space-y-2">
      <button onClick={subscribe} disabled={busy} className="btn-gradient block w-full text-center text-sm">
        {busy ? "Opening checkout…" : "Choose Noelia"}
      </button>
      {error && <p className="text-center text-xs text-red-600">{error}</p>}
    </div>
  );
}
