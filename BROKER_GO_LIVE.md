# MyStocks broker connection: switching on

Built against the MyStocks Partner API v1 (OpenAPI 3.1, downloaded 11 December 2026). Code: `api/_mystocks-broker.js`,
`api/broker.js` (investor endpoint), `api/mystocks-webhook.js` (signed updates). Tests: `test/broker-connection.test.js`.

## What it does
- Opens one MyStocks sub-account per Kete investor (`externalId` = `kete-<user id>`), once, with an idempotency key.
- Blocks quotes and orders until MyStocks shows the investor's KYC as `VERIFIED`. Kete asserts KYC only from a completed
  identity-provider result with the provider's name and reference (`assertKyc`), never by hand.
- Orders: quote, then submit with a signed confirmation (one write; a lost reply is recovered by reference), status, cancel.
- Writes (open, submit, cancel) need a verified device and respect fraud holds and authenticator sign-in.
- Webhooks: HMAC-SHA256 over the exact body (`x-mystocks-signature`), each delivery recorded once in `kete_broker_events`.

## Environments
| Where | Mode | Needs |
|---|---|---|
| Preview (`kete-brand-assets`) | Sandbox, virtual money | `MYSTOCKS_SANDBOX_API_KEY` starting `sk_sandbox_` (already set) |
| Production (www.ketecapital.com) | Off until all three are set | `MYSTOCKS_LIVE_ENABLED=true`, `MYSTOCKS_LIVE_API_KEY` starting `pk_live_`, MyStocks' written Live approval |
| Anywhere else | Off | — |

## Owner steps (no code)
1. Approve the database change `20261211120000_broker_events` in chat ("I approve applying 20261211120000_broker_events").
2. Webhooks: make a random secret of 32+ characters. In Vercel set `MYSTOCKS_WEBHOOK_SECRET` (per environment) and
   `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API keys → service_role; mark Sensitive). Register
   `https://<site>/api/mystocks-webhook` with MyStocks with the same secret and the events `trade.settled`, `trade.rejected`,
   `kyc.updated`, `deposit.confirmed`, `withdraw.confirmed`, `account.frozen`.
3. Live, after MyStocks approves in writing: Production only, set `MYSTOCKS_LIVE_API_KEY` and `MYSTOCKS_LIVE_ENABLED=true`, redeploy.
4. Turn off: remove `MYSTOCKS_LIVE_ENABLED` and redeploy. Undo the table with `supabase/rollbacks/20261211120000_broker_events.down.sql`.

## Still open (needs MyStocks' answers)
- How customers fund and withdraw (direct to MyStocks or through partner float). Deposits are virtual on Preview only.
- Which identity checks MyStocks requires before a KYC assertion, and which providers it accepts.
