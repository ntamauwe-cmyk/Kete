# Kete production build checklist

Kete is scoped as a full investment app for African investors investing in African and international products. This checklist is the release plan and status record; it distinguishes interface work from live, partner-backed investment services.

Status key: **Done** = implemented and verified; **Partial** = interface or limited integration exists, but is not production-ready; **Open** = required work remains.

## Current build status

- [x] Premium Kete web interface and primary navigation.
- [~] Responsive Kete workspace with public market directory, multi-asset comparison, investor account, portfolio, and provider navigation.
- [~] Supabase email sign-up/sign-in/sign-out and password recovery flows implemented; redirect allowlist, email confirmation, and account recovery must be configured and verified in the deployed project.
- [x] User-owned profiles, watchlists and positions are protected by existing row-level security policies; a user-scoped portfolio trade ledger and migration are added.
- [~] Investor portfolio calculates open cost basis and realized profit/loss from recorded transactions. Live valuations and unrealized profit/loss are gated on approved market-data rights and provider feed access.
- [~] MyStocks Africa catalogue and quotes proxy is implemented. The sandbox key is configured in Vercel Preview. Public display requires separate authorization.
- [~] The restricted MyStocks Preview workspace supports creating a test account, virtual funding, buy/sell quotes, simulated market orders, and holdings-to-fills reconciliation. Complete the signed-in sandbox acceptance scenarios before a controlled pilot.
- [~] The admin provider workspace records onboarding evidence. MyStocks Hosted Live approval and production credentials are external dependencies.
- [ ] Production trading, user account onboarding/KYC, payments and custody through a licensed provider.
- [ ] Confirm MyStocks data display and redistribution rights, then configure the approved provider key and feed access.
- [ ] Production portfolio reconciliation, real-time or delayed quote valuations, corporate actions, FX conversion and verified P&L.
- [ ] Compliance, security, operations, support, and launch-readiness sign-off.

## Compulsory for production

### 1. Product access and investor accounts

- [~] Supabase authentication: registration, sign-in, sign-out, recovery and session refresh are implemented. Account deletion and deployed redirect/confirmation verification remain.
- [ ] Investor profile, country/residency, base currency, preferences, and consent records.
- [ ] Server-side authorization and row-level security for every investor-owned record.
- [ ] KYC/AML and sanctions screening through the selected regulated partner; clear review, rejection, and retry states.
- [ ] Accessible web experience and mobile-responsive flows, including low-bandwidth handling.

### 2. Trustworthy instruments, quotes, and analytics

- [ ] Licensed, contractually approved market-data source for each supported exchange and instrument; document permitted display, derived analytics, caching, and redistribution.
- [ ] Instrument master with exchange, currency, identifiers, trading hours, fund domicile, asset class, and trading status.
- [ ] Quote timestamps, source, delay/live status, market-open state, stale-data handling, and outage messaging.
- [ ] Corporate actions and distributions: splits, dividends, fund distributions, delistings, and symbol changes.
- [ ] Verified product facts with dated issuer/provider sources: expense ratio, holdings, risk, eligibility, minimums, and disclosures.
- [ ] Performance charts and comparisons based only on licensed, adjusted history; show period, currency, fee treatment, and data freshness.
- [ ] Portfolio analytics: market value, cost basis, realized/unrealized gains, returns, cash, currency exposure, concentration, and allocation drift.
- [ ] Unit tests and reconciliation checks for calculations, FX conversion, rounding, and corporate actions.

### 3. Funding, orders, and custody

- [ ] Signed agreements and production credentials with each execution, custody, and payment provider.
- [ ] Provider-hosted or approved investor onboarding and account-linking flow.
- [ ] Real buy/sell order flow with pre-trade quote, quantity/amount, order type, estimated charges, FX, market-hours checks, review, and explicit confirmation.
- [ ] Order lifecycle and idempotency: accepted, rejected, partially filled, filled, canceled, expired, and provider reconciliation.
- [ ] Direct-to-provider cash and bank-transfer options with clear beneficiary, reference, fees, settlement status, and failed-payment recovery.
- [ ] No simulated or sample order may appear to have moved money or executed a trade.
- [ ] Holdings, cash balances, orders, and statements reconciled with the provider; clear discrepancy and incident handling.

### 4. Safety, compliance, and customer operations

- [ ] Country-by-country legal review of Kete's role, investment communications, referrals, fees, data handling, and required registrations/permissions.
- [ ] Approved risk disclosures, product documents, complaints process, privacy notice, terms, and fee schedule.
- [ ] Suitability/appropriateness requirements and investment-promotion review as determined by local counsel and partners.
- [ ] Audit trail for consent, quote shown, order intent, confirmation, provider response, and account changes.
- [ ] Encryption, secrets management, least privilege, dependency review, backup/restore, retention/deletion controls, and security incident plan.
- [ ] Monitoring for API failures, stale feeds, failed orders, payment mismatches, suspicious activity, and unusual account access.
- [ ] Customer support process, escalation owners, status page, and incident communications.
- [ ] Accessibility review, browser/device checks, and production deployment/rollback procedure.

### 5. Commercial sustainability

- [ ] Confirm provider-supported revenue channels and written fee/referral terms before forecasting revenue.
- [ ] Display Kete's charges separately from provider, exchange, fund, tax, FX, and payment charges.
- [ ] Model contribution margin per active investor and per trade, including data licences, payment costs, support, compliance, cloud, and acquisition.
- [ ] Measure activation, funded accounts, retained investors, support cost, referral conversion, and gross margin.
- [ ] Offer paid analytics or subscription benefits only where delivered value and local rules support them; avoid relying on undisclosed execution incentives.

## Proposed Kete innovations

These are differentiators to build after the production foundations and partner data are in place:

1. **One African-to-global basket:** let an investor plan a basket across local and international products with each market, currency, provider, and order path clearly identified.
2. **True all-in cost view:** estimate fund expenses, provider charges, transfer/payment charges, and FX impact side by side, showing which values are known, estimated, or unavailable.
3. **Holdings overlap and concentration:** reveal overlap between funds and underlying country, sector, currency, and issuer exposures instead of relying only on fund labels.
4. **Basket health and drift:** show allocation changes, concentration warnings, and user-set rebalance bands without presenting them as personalized investment advice.
5. **Investor-controlled recurring plans:** scheduled contributions and fractional/amount-based investing where the execution partner supports it, with funding and execution status visible.
6. **Plain-language scenario lens:** show historical drawdowns and transparent hypothetical stress scenarios, with assumptions and limitations visible.
7. **Local-first investor reporting:** clear multi-currency statements and activity history that explain deposits, orders, distributions, FX conversion, fees, and realized/unrealized performance.
8. **Reliable low-bandwidth access:** lightweight portfolio summaries, resumable onboarding, and explicit offline/stale-data states for users with inconsistent connectivity.

## Launch gates

Kete should be called production-ready only after all compulsory items relevant to the launch countries and supported products are complete, independently checked, and backed by signed provider/data agreements. Paper trading, sample listings, and interface-only flows do not satisfy these gates.
