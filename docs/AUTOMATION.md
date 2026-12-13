# Automated daily improvement — how it runs

Noelia improves itself every day: it grows the catalog via the ingestion pipeline
and/or makes one safe, verified change, then opens a draft PR for review. Nothing
is pushed straight to the production branch (`claude/language-learning-app-vfwbQ`,
which Vercel deploys). The single
playbook both layers follow is `.claude/daily-improve.md`. Three layers, most
autonomous first:

## 0. Living agent (runs now, no go-live key) — Claude Code Remote Routine

A scheduled **Routine** spawns a fresh Claude Code session in the owner's remote
environment every day and runs the `.claude/daily-improve.md` playbook end to end
— orient, pick a focus, author/verify, push. It runs on the owner's Claude
account (not the app's `ANTHROPIC_API_KEY`), so it works **before** go-live.

- Managed from any Claude Code session with the `list_triggers` / `update_trigger`
  / `delete_trigger` tools (search "trigger" to load them). The Routine is named
  **"Noelia daily improvement agent"**.
- Change cadence or pause it there; it needs no repository secrets.
- Each firing is a normal session; its work shows up as a draft PR from a
  `daily-agent/<date>` branch into `claude/language-learning-app-vfwbQ`.

## 1. Durable (survives everything) — GitHub Actions

`.github/workflows/daily-agent.yml` runs on GitHub's own schedule (every 8 hours),
independent of any Claude session. It executes the same playbook, verifies `tsc` +
`build`, then opens a draft PR from a `daily-agent/<date>-run-<id>` branch.
The agent itself runs with a read-only token and no stored git credentials; a
separate job, which runs none of the agent's code, applies its commits on a fresh
checkout, pushes the review branch and opens the draft PR.

**It stays dormant until you flip it on at go-live** — add one repository secret:

- **`ANTHROPIC_API_KEY`** — Settings → Secrets and variables → Actions → New
  repository secret.

The built-in `GITHUB_TOKEN` pushes the review branch and opens the PR (the
publish job grants `contents: write` and `pull-requests: write`). Opening the PR
also needs **Settings → Actions → General → Workflow permissions → "Allow GitHub
Actions to create and approve pull requests"**; without it the branch is pushed
and the run fails with a link to open the PR by hand. PRs opened by
`GITHUB_TOKEN` don't start CI on their own: push a commit to the branch, or close
and reopen the PR, to run checks before merging. You can also trigger a run any time from the Actions
tab ("Run workflow"). If you want to change cadence, edit the `cron:` line.

> First real run: after adding the key, open the Actions tab, run it manually
> once, and confirm the `claude` invocation + commit succeed on the runner
> (headless-CLI flags occasionally change between versions — adjust the "Run the
> daily agent" step if needed).

## 2. Applying new courses to the live database

The agent commits course **seed SQL** and a numbered `noelia_update_N.sql`. To
land those in production you either:

- **Manual (today):** run the day's `noelia_update_N.sql` in the Supabase SQL
  editor (idempotent — safe to run once or many times), or
- **Automated (optional):** add a Supabase step to the workflow using
  `SUPABASE_DB_URL` as a secret and `psql`/`supabase db push`. Left off by
  default so no DB credentials sit in CI until you choose to.

## 3. What each run does (see `.claude/daily-improve.md`)

1. Sync the branch, health-check (`tsc`, `build`).
2. Add 2–3 new courses (open-licensed sources only, per
   `docs/UNIVERSITY_SOURCES.md`), each validated through
   `scripts/ingest/build-sql.mjs`.
3. One extra safe improvement if clearly safe.
4. Verify, log to `docs/improvement-log.md`, commit, open a draft PR. A person
   reviews and merges; nothing auto-ships.

## Guardrails

- Never pushes to the production branch, and never commits a red build.
- Content is idempotent + source-credited; only genuinely open licenses.
- No user-facing "AI" wording.
- A university appears on the landing strip only after a real course from it exists.
