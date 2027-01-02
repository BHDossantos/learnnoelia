// Preserve the requested first-party page across auth without accepting cross-site redirects.
export function safeAuthDestination(requested: string | null | undefined): string {
  if (!requested || !requested.startsWith("/") || requested.startsWith("//") ||
      /[\\\u0000-\u001f\u007f]/.test(requested)) return "/";
  try {
    const base = "https://local.invalid";
    const url = new URL(requested, base);
    if (url.origin !== base || url.pathname.startsWith("//") ||
        url.pathname === "/sign-in" || url.pathname === "/auth/callback") return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}

export function authCallbackUrl(origin: string, requested?: string | null): string {
  const destination = safeAuthDestination(requested);
  const url = new URL("/auth/callback", origin);
  if (destination !== "/") url.searchParams.set("redirectTo", destination);
  return url.toString();
}
