-- 0056: take_rate_limit is server-only.
--
-- It was executable by anon and authenticated through /rest/v1/rpc, so anyone
-- could call it with another person's key (for example the magic-link key for
-- their email) and lock them out of sign-in, or fill rate_limits with junk.
-- The app now calls it with the service role (src/lib/rate-limit.ts), so the
-- public roles no longer need EXECUTE. Apply AFTER the app change is deployed:
-- before that, the limiter fails open (no limit), never closed.
revoke execute on function public.take_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.take_rate_limit(text, int, int) to service_role;
