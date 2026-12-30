"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { UI_LOCALES, LOCALE_META, LOCALE_COOKIE, isUiLocale, type UiLocale } from "@/lib/i18n/config";

/**
 * Let the browser provide keyboard, screen-reader and mobile-native selection.
 * The server remains the source of truth for the translated interface.
 */
export function LanguageSwitcher({ current }: { current: UiLocale }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(locale: string) {
    if (!isUiLocale(locale) || locale === current) return;
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    // Unlike a boolean cleared only when the locale changes, the transition
    // releases the control even if the server responds with the same locale.
    startTransition(() => router.refresh());
  }

  return (
    <select
      aria-label="Change language"
      aria-busy={pending}
      className="max-w-[5rem] rounded-lg border border-black/10 bg-white px-1.5 py-1.5 text-sm font-medium text-ink-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:border-white/20 dark:bg-ink-900 dark:text-white sm:max-w-none sm:px-2.5"
      value={current}
      disabled={pending}
      onChange={(event) => choose(event.target.value)}
    >
      {UI_LOCALES.map((locale) => (
        <option key={locale} value={locale} lang={locale}>
          {LOCALE_META[locale].native}
        </option>
      ))}
    </select>
  );
}
