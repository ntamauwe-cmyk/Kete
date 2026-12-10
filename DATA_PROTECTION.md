# Kete data protection: encryption and key custody

Checklist item 1.I.3. Last reviewed 10 December 2026 against commit history on `kete-brand-assets` and the hosted Supabase project `hfopxognxnydxkbhiiuz`.

Kete is noncustodial. Investor money, identity documents, bank details and broker credentials are held by the regulated provider. Kete stores account preferences, plans, research notes, recorded trades and security records. The rule that follows from this: **Kete never stores a regulated identifier or payment credential when the provider can hold it and give Kete a reference instead.**

## What Kete stores

| Where | Data | Sensitivity | Protection |
| --- | --- | --- | --- |
| Supabase `auth` | Email, password hash, sessions, passkeys, authenticator factors | High | Managed by Supabase Auth. Passwords are hashed by Supabase; Kete never sees or stores them. |
| `profiles` | Display name, country, preferred currency | Personal | Row-level security: owner only. |
| `investor_goals`, `investor_risk_assessments`, `investor_price_targets`, `watchlist_*`, `portfolio_*` | Goals and amounts, risk answers, price targets, saved investments and notes, recorded trades and positions | Personal financial | Row-level security: owner only. No identity numbers, bank or card data. |
| `investor_verification_requests` | That a verification was requested, and when | Personal | Owner only. KYC documents, BVN and NIN go to the verification provider, never to Kete. |
| `kete_devices` | Device label and a SHA-256 hash of the device secret | Security | The raw secret stays in the investor's browser. The hash column is not readable through the API. |
| `kete_security_events`, `kete_fraud_*` | Security events with network prefixes (/24 or /48), fraud cases and reviews | Security | Append-only, hash-chained events; investors read their own events and administrators read all of them. Full IP addresses are never shown. |
| `kete_private.pending_admins` | Email addresses awaiting administrator access | Personal | Private schema with no API access. |

A read-only inventory of every column in `public` and `kete_private` on the hosted project, run on 10 December 2026, matched this table. No column holds an identity number, bank account, card number, document image or provider credential.

## Encryption in transit

| Connection | Protection | Evidence |
| --- | --- | --- |
| Browser → Kete (Vercel) | HTTPS only. Plain HTTP is redirected (308). `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` is served by the platform. The CSP sets `upgrade-insecure-requests`. | Live headers on the Preview, 10 December 2026. `test/data-protection.test.js`. |
| Browser → Supabase | HTTPS. The CSP allows connections only to Kete and `https://hfopxognxnydxkbhiiuz.supabase.co`. Supabase project APIs accept only TLS 1.2 or 1.3. | CSP test. Supabase platform security documentation. |
| Kete server routes → providers (MyStocks, Alpaca Paper, SEC, ECB) | HTTPS only. Every provider address in source is `https://`. | `test/data-protection.test.js` scans every route; the unauthenticated-route test asserts that all outbound calls are HTTPS. |
| Supabase internal | Postgres has SSL on. Kete never connects to Postgres directly; it uses the HTTPS Data API only. The only non-TLS session observed was Supabase's own metrics exporter on loopback (`::1`). | Read-only query of `pg_stat_ssl`, 10 December 2026. |

## Encryption at rest

| Store | Protection | Status |
| --- | --- | --- |
| Supabase database and backups | Platform-managed disk encryption | Supabase must attest to this. The owner should record it from Supabase's security documentation or compliance report before launch. |
| Vercel environment variables | Encrypted by Vercel and readable only by server routes at runtime | Platform-managed. |
| Provider systems (MyStocks, Alpaca, verification and payment providers) | Provider responsibility under their agreements | Record each provider's attestation in its provider onboarding checks. |
| Investor browser | The session token, the device secret and guest-only local lists are stored in `localStorage` | Protected by the browser profile and by `script-src 'self'`, which stops injected scripts from reading them. Sign-out removes the session and device-session link. |

Kete does not add its own column encryption today because it stores no regulated identifiers. If that ever changes, store the value in Supabase Vault or keep only the provider's reference.

## Key custody

| Credential | Held by | Reaches the browser? | Rotation |
| --- | --- | --- | --- |
| Supabase publishable key | Shipped in `index.html` | Yes, by design. It grants nothing beyond row-level security. | On demand from the Supabase dashboard. |
| Supabase secret or service-role key | Not used by Kete | No | Not applicable. Server routes act with the investor's own token. |
| `MYSTOCKS_SANDBOX_API_KEY` | Vercel environment (Preview) | No | Rotate in the MyStocks partner portal, then update Vercel. |
| `ALPACA_PAPER_KEY_ID`, `ALPACA_PAPER_SECRET_KEY` | Vercel environment (Preview) | No | **Rotate now:** a paper credential was pasted in an earlier chat. |
| Investor session tokens | The investor's browser | Their own token only | Supabase refresh rotation. Sessions can be ended from Account security. |
| Device secrets | The investor's browser; Kete keeps only a SHA-256 hash | Their own secret only | Replaced automatically when a device is removed. |

## Automated guards

- `test/data-protection.test.js` checks that:
  - browser modules do not name server-only variables, contain credential patterns or use plain HTTP;
  - server routes read credentials only from the environment and call providers over HTTPS;
  - any new server credential must be registered in `data-protection.js`, and no secret uses a `VITE_` name;
  - the security headers stay in place;
  - every signed-in or administrator route refuses requests without a session, answers with `private, no-store`, leaks no configuration and calls no provider before checking the session.
- `npm run check:bundle` runs in CI after the build. It scans every shipped file for the same credential patterns, server variable names and plain-HTTP URLs.
- `test/device-sessions-migration.test.js` checks that the device-secret hash cannot be read through the API.

## Owner actions before launch

1. Turn on **Enforce SSL on incoming connections** in the Supabase project's Database settings. Kete itself uses HTTPS only, so this protects any future direct database client.
2. Record Supabase's at-rest encryption attestation, and each provider's, in the provider onboarding checks.
3. Rotate the Alpaca paper credential that was shared in chat.
4. Decide HSTS preload for the custom launch domain. Preloading applies to every subdomain and is hard to reverse.
