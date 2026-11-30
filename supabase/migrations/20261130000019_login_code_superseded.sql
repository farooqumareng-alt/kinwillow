-- F5 (2026-11-30 audit): record WHY a login code stopped working.
-- Until now, requesting a new code silently marked every earlier unused
-- code as used_at, and verify could not tell a superseded code from an
-- expired or wrong one — users were told a 10-minute-old code had
-- "expired" when a newer code had simply replaced it. The start route now
-- stamps superseded_at alongside used_at, and verify answers honestly.
-- Run in the Supabase SQL editor (project gelitbdxtqexwspjfotg). Safe to re-run.

alter table public.login_codes
  add column if not exists superseded_at timestamptz;
