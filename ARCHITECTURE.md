# Kete architecture — from scratch

## Product boundary

Kete is a discovery, comparison and portfolio workspace. Partner banks/brokers/providers own regulated onboarding, KYC/AML, investor assessment, payment collection for investments, custody, execution, confirmations, statements and product servicing. Investment principal goes from investor to provider. Kete charges a separate disclosed service fee only if/when a real service is enabled. Initial prototype uses sample data and simulated provider handoffs.

## System map

```mermaid
flowchart LR
  U[Investor web/mobile app] --> FE[Web client]
  FE --> API[Kete API]
  FE --> IDP[Identity provider]
  FE -->|consented read only| CONS[Provider connection service]
  FE -->|redirect or embedded session| HAND[Provider handoff]
  API --> CAT[ETF catalog and normalized data]
  API --> CMP[Comparison, costs and portfolio analytics]
  API --> PARTNER[Provider integration gateway]
  API --> PROF[User profile, watchlists and preferences]
  API --> AUD[Consent, audit and event log]
  CAT --> MARKET[Licensed market data / issuer factsheets]
  PARTNER <-->|API, webhooks, secure redirect| P[Bank / broker / fund provider]
  P -->|onboarding, payment, custody, execution| INVEST[Investor account and ETF holdings]
  P -->|status events, subject to consent| PARTNER
  PARTNER -->|signed webhooks| API
  ADMIN[Provider operations console] --> API
  ADMIN --> CAT
```

## Major components

1. **Client:** responsive web app first; mobile-ready navigation; accessible components; no investment credentials or principal handled by Kete.
2. **Identity and consent:** account auth, MFA option, consent receipts and data minimization. KYC stays with provider in initial release.
3. **Catalog ingestion:** provider/issuer feeds, schema validation, provenance, timestamps, stale-data flags and review queue.
4. **ETF normalized catalog:** ticker/ISIN, exchange, provider availability, index, asset class, domicile, currency, total expense ratio, holdings, distribution policy, liquidity fields and source metadata.
5. **Comparison engine:** user-selected filters; normalized costs; holding-period estimate; FX assumptions and explicit unknowns; no personalized ranking in first release.
6. **Portfolio workspace:** manual positions/watchlists first; later statement import and consented read-only broker connections. Mark values and timestamps as estimates.
7. **Provider gateway:** provider registry, eligible-country/product rules, onboarding link or OAuth/OIDC handoff, state/nonce, attribution, signed webhooks, idempotency, status mapping and reconciliation.
8. **Provider console:** catalog updates, availability/eligibility, sandbox credentials, callback configuration, handoff analytics, webhook replay, incident status and contracts/fee schedule metadata. The current browser prototype demonstrates local catalog drafts, eligibility notes, handoff guide and simulated referral statuses only; no real credentials or webhooks are active.
9. **Billing:** separate consumer service fees and provider SaaS invoices; investment principal is never routed through Kete. Revenue events are auditable and disclosed.
10. **Compliance/security:** legal-entity and licence status directory, risk/fee disclosures, records, role-based admin, encryption, secrets management, retention controls, monitoring, incident response and periodic access review.

## Data flow for a provider handoff

1. User chooses a fund and provider; Kete shows product, provider, all available costs, data timestamps, risks and compensation disclosures.
2. Kete creates a short-lived, single-use signed handoff token containing opaque referral/session identifiers and selected product only (no investment amount unless user opts in and provider supports it).
3. Browser redirects to provider-hosted onboarding/checkout. Provider authenticates and collects any required KYC, suitability and payment details.
4. Provider returns user to an allowlisted Kete callback with an opaque state; Kete validates state and displays status, never asserting execution until confirmed.
5. Provider posts a signed, replay-protected event for referral completion/order status if contract and consent allow. Kete records minimal status and attribution data.
6. User can view the provider's account/statement directly; optional read-only aggregation requires a separate consented integration.

## MVP delivery sequence

- **Stage 0 — prototype:** static/synthetic ETF catalog, responsive views, compare, watchlist, simple portfolio totals, transparent fee estimate, provider handoff preview and explicit simulated/live status.
- **Stage 1 — research MVP:** production-quality catalog provenance and costs; analytics; provider-hosted referral links; provider dashboard; manual portfolio tracking; privacy and terms.
- **Stage 2 — partner beta:** signed provider contracts, sandbox, OAuth/handoff, callback and webhooks, reconciliation, real fee schedules; legal determination and any required SEC registration/partner sponsorship before soliciting or routing orders.
- **Stage 3 — scale:** read-only portfolio connectivity, multilingual support, local markets/providers, paid provider APIs/white-label, optional premium user tools, observability and disaster recovery.

## Initial data entities

`User`, `ConsentReceipt`, `Provider`, `ProviderProductAvailability`, `ETF`, `ETFDataSource`, `FeeSchedule`, `WatchlistItem`, `Portfolio`, `Position`, `HandoffSession`, `ReferralEvent`, `ProviderWebhook`, `DisclosureVersion`, `AuditEvent`, `Subscription`, `Invoice`.

Every product field carries `source`, `observed_at`, `valid_from`, `valid_until` where supplied, and `verification_status`. Every monetary field carries currency and whether it is a live quote, provider quote, user estimate, or illustrative sample.

## Non-goals for initial build

Custody, investment wallets, pooled client funds, order execution, internal FX conversion, fractional share ledger, tailored advice, automated rebalancing, guaranteed returns and synthetic live-performance data.
