import { NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { safeAuthDestination } from "@/lib/auth-destination";

type CookieToSet = { name: string; value: string; options: CookieOptions };

// OAuth (PKCE) callback: exchange the provider code for a session, set the
// auth cookies, and land the user on the app.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");

  // Behind Vercel's proxy req.url's origin can differ from the host the
  // browser is on — build redirects from the forwarded host instead.
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const origin = host ? `${proto}://${host}` : url.origin;

  const redirectTo = safeAuthDestination(url.searchParams.get("redirectTo"));
  function failure(message: string) {
    // Keep the existing percent-encoded error URL contract (%20, not +)
    // while appending only the validated same-site destination.
    const query = "error=" + encodeURIComponent(message) +
      (redirectTo !== "/" ? "&redirectTo=" + encodeURIComponent(redirectTo) : "");
    return NextResponse.redirect(new URL("/sign-in?" + query, origin));
  }

  // Preserve the same-site intent even when provider authentication fails.
  const providerError =
    url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (!code && providerError) return failure(providerError);

  if (code) {
    const cookieStore = await cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (toSet: CookieToSet[]) =>
            toSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            ),
        },
      },
    );
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return failure(error.message);
    }
  }

  return NextResponse.redirect(new URL(redirectTo, origin));
}
