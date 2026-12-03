import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

// DB-backed fixed-window limiter (works across serverless instances).
// Fails OPEN on infrastructure errors: a broken limiter should degrade to
// "no limit", never to "nobody can sign in".
export async function takeRateLimit(
  key: string,
  max: number,
  windowSeconds: number,
): Promise<boolean> {
  try {
    // Service role when configured: migration 0056 removes anon/authenticated
    // EXECUTE so visitors cannot burn other people's limits via the REST API.
    const supabase = supabaseAdmin() ?? (await supabaseServer());
    const { data, error } = await supabase.rpc("take_rate_limit", {
      p_key: key,
      p_max: max,
      p_window_seconds: windowSeconds,
    });
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}
