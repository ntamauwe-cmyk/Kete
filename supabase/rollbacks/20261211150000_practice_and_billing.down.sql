-- Undo for 20261211150000_practice_and_billing.sql. Deletes all practice accounts, trades and subscription records.
drop function if exists public.kete_practice_fill(uuid, text, text, text, text, text, numeric, numeric, numeric, numeric, timestamptz, text);
drop table if exists public.kete_billing_events;
drop table if exists public.kete_subscriptions;
drop table if exists public.practice_trades;
drop table if exists public.practice_accounts;
