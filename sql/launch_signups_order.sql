-- ZELYTE — launch_signups: save the order someone reserved
--
-- MIGRATION. Run this in the Supabase SQL editor before (or soon after)
-- deploying the main.js that sends these columns. Until it has run, main.js
-- notices PostgREST rejecting the unknown columns and retries once with just
-- email, flavor and source, so no signup is ever lost; the order is still in
-- `source` (e.g. order:5:mint3-cherry2:sub:2:bonus-cherry). After it has run, every order
-- form signup also fills the columns below.
--
-- Safe to run more than once: every statement is idempotent.
--
--   pack          'pro' (3 tins) or 'elite' (5 tins)
--   plan          'sub' or 'once'
--   every_months  1, 2 or 3; null for a one-time order
--   mint_qty      Crispy Mint tins
--   cherry_qty    Black Cherry tins
--   bonus_flavor  the flavor of the free tin in box 2: 'mint' or 'cherry';
--                 5-tin subscriptions only, null otherwise (also in source as
--                 :bonus-mint / :bonus-cherry)
--   page          the page they reserved from (/shop.html, /crispy-mint.html…)
--   cart_url      the link that rebuilds this exact order on shop.html; the
--                 launch email links to it (Klaviyo profile property cart_url)
--   selected_at   when they submitted it (the browser's clock)

alter table public.launch_signups add column if not exists pack text;
alter table public.launch_signups add column if not exists plan text;
alter table public.launch_signups add column if not exists every_months smallint;
alter table public.launch_signups add column if not exists mint_qty smallint;
alter table public.launch_signups add column if not exists cherry_qty smallint;
alter table public.launch_signups add column if not exists bonus_flavor text;
alter table public.launch_signups add column if not exists page text;
alter table public.launch_signups add column if not exists cart_url text;
alter table public.launch_signups add column if not exists selected_at timestamptz;

alter table public.launch_signups drop constraint if exists launch_signups_order_check;
alter table public.launch_signups add constraint launch_signups_order_check check (
  (pack is null or pack in ('pro', 'elite')) and
  (plan is null or plan in ('sub', 'once')) and
  (every_months is null or every_months between 1 and 12) and
  (mint_qty is null or mint_qty between 0 and 5) and
  (cherry_qty is null or cherry_qty between 0 and 5) and
  (bonus_flavor is null or bonus_flavor in ('mint', 'cherry')) and
  (page is null or length(page) <= 200) and
  (cart_url is null or (length(cart_url) <= 500 and cart_url like 'https://%'))
);

-- NO RLS CHANGE, on purpose. The anon key may still only INSERT (see
-- launch_signups.sql); it cannot read, update or delete any row. One row per
-- email still holds (the unique index on lower(email)), so a second submit
-- from the same address keeps its FIRST order: the anon key has no way to
-- overwrite it, and giving it one would let anyone rewrite anyone's choice.
