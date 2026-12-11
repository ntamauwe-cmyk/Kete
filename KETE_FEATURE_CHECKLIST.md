# Kete feature checklist

Source: the user's investment-app checklist supplied on 8 December 2026. Work through the sections and items in order. A checked item needs an implementation in Kete and evidence that the intended user can complete the flow in the target environment. Existing preview capabilities are evidence for the relevant environment. Record provider approvals, data rights, and production checks on the items that depend on them.

## Registration verification

**1.A.1 Easy registration — verified in Preview.**

- Kete Preview has separate registration and sign-in forms. Before Custom SMTP was connected, a Supabase team account successfully registered and signed in using the built-in mail service.
- The confirmation screen can request a fresh link, and unconfirmed sign-ins open that screen with the email prefilled.
- Registration verifies a returned signup session with Supabase before showing confirmation success. Invalid or expired links offer a fresh confirmation request, and the callback token is removed from the visible URL.
- 8 December 2026, Preview at `084c201`: an invalid signup session did not show a success message, its token was cleared from the URL, and an expired link offered resend. Supabase Auth still showed built-in email delivery with no configured Send Email hook.
- 9 December 2026: Spaceship manages the DNS for `ketecapital.com`. Proposed sender is `accounts@ketecapital.com`. Set up the mailbox in Spacemail and configure Supabase Auth Custom SMTP with `mail.spacemail.com`, port `465` (TLS), and the full mailbox address as username. Credentials belong in Supabase Auth settings. [Spacemail SMTP settings](https://www.spaceship.com/knowledgebase/set-up-spacemail-outlook-imap-pop3/) · [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- 9 December 2026: after Custom SMTP was configured, a signup request using the Preview redirect returned HTTP 500. Supabase Auth logged Spacemail rejecting SMTP authentication with `535 5.7.8`. No test account was created. Verify the primary mailbox credentials and repeat the delivery test.
- 9 December 2026, after mailbox setup: the public signup endpoint accepted the Preview test registration, and Supabase recorded that it sent the confirmation. The test account was awaiting confirmation. The inbox and confirmation link still need verification before the sign-in test.
- 9 December 2026: a new test investor used the delivered confirmation link and returned to the Preview sign-in page. Supabase showed the confirmed email, the normal password sign-in returned a valid session, and the account accessed its private profile. The test session was closed.
- Evidence to record: deployment and date, test environment, account type, result and any remaining limitation. Keep credentials, IDs and confirmation links out of this file.

## Onboarding dependencies

- **1.A.2 KYC verification — 50%.** Portfolio → Identity verification lets signed-in investors save a request and see its status. On 9 December 2026, database tests verified that repeat requests preserve the original timestamp, other investors cannot read the request, and signed-out access is denied. The request contains an account identifier, a request version and a timestamp. The provider test still needs an approved workspace to check document collection, results, retry and the MyStocks handoff.
- Items 1.A.2–1.A.6 require an approved verification and screening provider. MyStocks asks partners to verify customers before submitting a verified status. Dojah documents identity, Nigerian BVN/NIN, and AML screening; the provider choice, enabled checks and review ownership still need confirmation. [MyStocks onboarding](https://partners.mystocks.africa/partners/docs/quickstart) · [Dojah verification coverage](https://support.dojah.io/articles/what-does-dojah-do)
- **1.A.8 Biometric login — 50%.** Kete integrates Supabase passkey sign-in, enrollment and removal. For acceptance, configure and verify the launch HTTPS origin in Vercel and Supabase Auth. Set `VITE_KETE_PASSKEY_ORIGIN` to that exact origin, then test device enrollment, sign-in, cancellation, revoked credentials and the existing password recovery flow with a test investor. Supabase currently labels the passkey API experimental. [Supabase passkeys](https://supabase.com/docs/guides/auth/passkeys)

## 1. Compulsory features

### A. User onboarding and compliance

- [x] Easy registration
- [ ] KYC verification
- [ ] Identity verification
- [ ] Nigeria BVN integration
- [ ] Nigeria NIN integration
- [ ] AML checks
- [x] Risk assessment questionnaire
- [ ] Biometric login

### B. Portfolio dashboard

**1.B.1 Total portfolio value — 75%.** MyStocks test accounts compare the provider-reported total with the sum of USD holding values and wallet cash. Missing values and discrepancies block a reconciled total. On 9 December 2026, Preview matched the funded USD 1,000 virtual test account. Customer account totals require live broker access and data rights. [MyStocks trading accounts](https://partners.mystocks.africa/partners/docs/trading-account)

**1.B.2 Daily gain or loss — 75%.** MyStocks daily snapshots verify changes in equity after net deposits and withdrawals. The test workspace shows the valuation dates and withholds a result when snapshots are missing or disagree. The remaining acceptance test is to reconcile a full trading day with approved customer account data, fills and corporate actions. [MyStocks portfolio performance](https://partners.mystocks.africa/partners/docs/portfolio-performance)

**1.B.3 Overall gain or loss — 75%.** MyStocks test accounts use all available history and validate the reported overall result against opening equity, closing equity and net cash flows. The coverage dates appear with the result. Compare the customer account result with broker statements covering dividends, unrealized gains and currency conversion before production. [MyStocks portfolio performance](https://partners.mystocks.africa/partners/docs/portfolio-performance)

**1.B.4 Asset allocation — 75%.** The MyStocks test account groups reconciled USD holdings by asset type and shows cash in the same denominator. Unclassified holdings are identified separately. Compare holdings and classifications against licensed broker records before launch.

**1.B.5 Cash balance — 75%.** MyStocks Preview displays virtual wallet cash, buying power, cash available to withdraw, unsettled sell proceeds, funds locked in open buy orders and settlement dates. The broker supplies each field. Verify settled cash and pending withdrawals against live customer account statements after production approval. [MyStocks buying power](https://partners.mystocks.africa/partners/docs/trading-account)

**1.B.6 Investment performance — 75%.** Kete displays the MyStocks cumulative time-weighted return across recent daily observations. Investors can inspect the underlying equity, deposits and withdrawals, and daily profit or loss dates in the test workspace. Compare the chart and records with a customer brokerage statement covering trades and cash flows after production access is approved. [MyStocks portfolio performance](https://partners.mystocks.africa/partners/docs/portfolio-performance)

- [ ] Total portfolio value
- [ ] Daily gain or loss
- [ ] Overall gain or loss
- [ ] Asset allocation
- [ ] Cash balance
- [ ] Investment performance

### C. Real-time prices

**1.C.1 Stock prices — 75%.** The Preview administrator market directory matches MyStocks delayed quotes by listing, exchange and currency. It calculates the change from the previous close when supplied. The 9 December 2026 Preview check displayed Safaricom at KES 33.85 with a provider timestamp. On the first mixed catalogue page, 34 of 50 listings displayed prices after the partial-batch fix. Public customer display and live acceptance require licensed feed access. [MyStocks quote schema](https://partners.mystocks.africa/partners/docs/endpoints/getBatchQuotes)

**1.C.2 ETF prices — 75%.** On 9 December 2026, the Preview ETF filter displayed prices for 40 of its first 50 listings. JSE listings including AGOGE.ZA and APACXJ.ZA showed local ZAR prices, provider times and session changes. Unavailable prices were left blank. Customer live-feed and display approval is still required. [MyStocks quote schema](https://partners.mystocks.africa/partners/docs/endpoints/getBatchQuotes)

**1.C.3 Bond prices — 50%.** The private MyStocks catalogue displays the provider's bond price per unit, coupon and maturity. Price and face value are separate fields. On 9 December 2026, Preview displayed all three available bond catalogue prices, including Botswana's BW6MT.BW at BWP 100 per unit. Verify observation times, accrued interest and clean/dirty pricing with the licensed provider. [MyStocks bonds reference](https://partners.mystocks.africa/partners/docs/bonds-funds)

**1.C.4 Currency rates — 50%.** Kete links to a freely available, dated ECB publication and displays its reference rates. The 9 December 2026 Preview test showed the 8 December publication and 17.42292 ZAR per USD, derived from the EUR reference values. Live NGN and KES coverage and executable funding rates still require a production FX provider. [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) · [ECB reuse terms](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html)

**1.C.5–1.C.9 Market indexes — awaiting feed approval.** The launch benchmark interpretation is S&P 500, Nasdaq Composite (COMP), NGX All-Share Index and FTSE 100. Each acceptance test needs the approved symbol, valuation timestamp, prior close, session status and written app display coverage. The Nasdaq Composite represents the broad Nasdaq market. [S&P DJI licensing](https://www.spglobal.com/spdji/en/about-us/data-index-licensing/) · [Nasdaq data](https://www.nasdaq.com/products/data) · [NGX authorized vendors](https://ngxgroup.com/exchange/data/vendors-list/) · [FTSE Russell data](https://www.lseg.com/en/ftse-russell/index-resources/indices-subscribe-data)

- [ ] Stock prices
- [ ] ETF prices
- [ ] Bond prices
- [ ] Currency rates
- [ ] Market indexes
  - [ ] S&P 500
  - [ ] Nasdaq index
  - [ ] NGX All-Share Index
  - [ ] FTSE 100

### D. Research centre

**1.D.1 Business summary — 75%.** An administrator can open a MyStocks business summary directly from a stock in the market directory. On 9 December 2026, Preview opened the exact Absa Group JSE and Access Holdings NGX listings from their stock rows. Customer access remains subject to the provider’s display rights and coverage. [MyStocks company intelligence](https://partners.mystocks.africa/partners/docs/company-intelligence)

**1.D.2 Management — awaiting source coverage.** MyStocks returned no structured management records for the verified profiles. Officer and director records need issuer disclosures or an approved reference feed with effective dates and a named owner for updates.

**1.D.3 Revenue — 75%.** The U.S. issuer research workspace matches names or tickers to SEC filers and selects reported annual revenue. Tests preserve the fiscal period, reporting currency, form, filing date and original EDGAR link. Microsoft annual revenue matched the SEC filing in Preview. African issuer coverage remains open. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

**1.D.4 Profit — 75%.** The U.S. issuer workspace extracts reported annual net income or loss. Tests cover negative values, amended filings and exclusion of operating income. Microsoft net income matched the SEC filing in Preview. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

**1.D.5 Market capitalization — 50%.** MyStocks supplies a market-cap amount without currency or observation date. Kete needs a dated market-cap feed or an approved price and verified shares outstanding. The cover-page SEC public float describes a narrower share base than total market capitalization. [Microsoft FY2026 filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm)

**1.D.6 Income statement — 75%.** The U.S. issuer research view shows selected income statement lines from the same fiscal period, currency and filing. Tests exclude unmatched values when a filing is amended. The SEC link opens the complete statement. Microsoft income statement lines rendered in Preview. African reporting coverage remains open. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

**1.D.7 Balance sheet — 75%.** The U.S. issuer workspace groups balances from the same reporting date, currency and annual filing. Tests reject quarterly balances and detect differences between reported total assets and reported liabilities plus equity. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

**1.D.8 Cash flow statement — 75%.** The SEC workspace shows reported annual operating, investing and financing cash flows, exchange effects and the reported net change when available. Tests preserve inflow and outflow signs and exclude quarterly or unrelated-currency records. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

**1.D.9–1.D.10 P/E and P/B.** The existing provider P/E needs a verified earnings basis and price date. P/B needs licensed market capitalization and book equity in a consistent currency. Both await a suitable priced source.

**1.D.11 Return on equity — 75%.** The SEC workspace divides annual income attributable to the parent by average opening and closing parent shareholders’ equity. Tests preserve negative returns and withhold the ratio for missing or non-positive equity. [CFA Institute ratio list](https://www.cfainstitute.org/sites/default/files/-/media/documents/support/programs/cfa/cfa_program_level_ii_financial_ratio_list.pdf)

**1.D.12 Dividend yield — 50%.** The preview research view can divide verified paid cash distributions over 365 days by a same-currency quote. Special cash payments are included where the provider reports them. Tests reject missing dates, mixed currencies and unverified payment history. Live customer data coverage is still required. [MyStocks dividend history](https://partners.mystocks.africa/partners/docs/endpoints/getDividendHistory)

**1.D.13 Debt-to-equity — 50%.** The SEC workspace divides reported current plus non-current debt by positive equity for the same annual filing and date. Tests withhold results for missing debt or zero equity and prevent substituting total liabilities for debt. [SEC EDGAR APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)

- [ ] Business summary
- [ ] Management
- [ ] Revenue
- [ ] Profit
- [ ] Market capitalization
- [ ] Income statement
- [ ] Balance sheet
- [ ] Cash flow statement
- [ ] P/E
- [ ] P/B
- [ ] Return on equity
- [ ] Dividend yield
- [ ] Debt-to-equity ratio

- **SEC acceptance on 9 December 2026.** After the authorized contact was configured, Vercel Preview found Microsoft by issuer name and returned USD 331.839 billion of annual revenue and USD 133.749 billion of net income. It displayed six income statement lines, seven balance-sheet lines with matching totals, four cash flow lines and 34.04% return on equity. It withheld debt-to-equity for missing comparable debt inputs. SEC-supported work still needs African issuer coverage. [Microsoft FY2026 filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526323660/msft-20260630.htm)

### E. Charts

- **1.E.1–1.E.10 chart acceptance on 9 December 2026.** Safaricom displayed 1, 13, 23, 65, 280 and 261 actual observations for the one-day through five-year ranges, in checklist order. The one-day chart showed sparse source coverage. RSI, MACD, moving average and Bollinger Bands rendered numeric results on the five-year chart. Public customer coverage still depends on the licensed feed. [MyStocks candles](https://partners.mystocks.africa/partners/docs/endpoints/getStockCandles)

**1.E.1 One day — 75%.** The administrator price history view can load MyStocks intraday observations for the selected African stock. The chart uses the latest available observation day, displays the listing currency and flags the source’s sampling cadence. Tests confirm that close-derived open, high and low values and missing volume are withheld. [MyStocks candles](https://partners.mystocks.africa/partners/docs/endpoints/getStockCandles)

- [ ] One day
- [ ] One week
- [ ] One month
- [ ] Three months
- [ ] One year
- [ ] Five years
- [ ] RSI
- [ ] MACD
- [ ] Moving average
- [ ] Bollinger Bands

### F. Trading engine

- [ ] Buy
- [ ] Sell
- [ ] Recurring investments
- [ ] Market order
- [ ] Limit order
- [ ] Stop loss
- [ ] Take profit

Verify supported instrument coverage and provider permissions for stocks, ETFs, bonds, debentures, mutual funds and treasury bills when testing the applicable catalogue, research, and trade items.

### G. Watchlists

- [x] Save assets
- [x] Organize lists
- [x] Track opportunities

Preview acceptance used the listed Botswana government bond BOTSGB0929.BW. The listing stayed saved after a reload and returned to the Save state after removal. Creating and renaming a list, moving a saved investment, and deleting the list retained the investment under Unfiled. The research note and review date survived a reload. Test records were removed after verification.

### H. Notifications

- [ ] Price targets
- [ ] Dividends
- [ ] Earnings reports
- [ ] Bond maturities
- [ ] News events

### I. Security

**1.I.2 Device verification — 75%, 10 December 2026.** Each browser keeps a random 256-bit device secret; Kete stores only its SHA-256 hash. A new device starts unverified. Account security sends a one-time Supabase sign-in link to the account email. The link verifies only the browser that requested it, for the same account, within 15 minutes; opened anywhere else it ends its own session and verifies nothing. The database accepts verification only when the session's `amr` shows an email link within ten minutes, so the browser cannot mark itself trusted. MyStocks account creation, virtual funding and order submission, and Alpaca paper submission and cancellation, now require a verified device and fail closed when the check is unavailable. Viewing the account is unaffected. Evidence: `test/device-sessions-migration.test.js` runs the migration in PGlite with a Supabase Auth stub (39 checks: password and stale links refused, other-device binding refused, cross-account access refused, direct writes refused, revoked secrets refused). `test/device-security.test.js` and `test/alpaca-orders.test.js` prove unverified, revoked, unregistered, ended and unavailable checks reach neither broker. Migration `20261210125836_device_sessions_activity_log` was applied to the hosted project on 10 December 2026 with owner approval; hosted checks confirmed RLS, no anonymous or direct-write access, unreadable secret hashes and the append-only trigger. Remaining: verify a new device, the email link, a blocked order and lost-device removal in Preview.

**1.I.3 Encryption — 75%, 10 December 2026.** `DATA_PROTECTION.md` maps what Kete stores, how each connection is encrypted, at-rest responsibility and who holds each key. Evidence:
- Live Preview headers show a 308 redirect from HTTP and HSTS with preload.
- The CSP restricts connections to Kete and the Supabase project over HTTPS.
- A read-only hosted query confirmed Postgres SSL is on. The only non-TLS session was Supabase's loopback metrics exporter.
- A hosted inventory of every column found no identity numbers, bank or card data, documents or provider credentials.
- No credentials appear in git history or the built bundle.
- `test/data-protection.test.js` covers HTTPS-only provider calls, server-only credentials, security headers, and `private, no-store` refusals from every signed-in route before any provider call.
- `npm run check:bundle` scans shipped files in CI.

Remaining owner actions:
- enable Supabase SSL enforcement;
- record Supabase and provider at-rest attestations;
- rotate the Alpaca paper credential shared in chat;
- decide HSTS preload for the launch domain.

**1.I.4 Fraud detection — 75%, 10 December 2026.** Migration `20261210155613_fraud_monitoring` (applied to the hosted project on 10 December 2026 after owner approval) evaluates every security event against five rules: repeated refused device verifications, a burst of new devices, sign-ins from three or more network prefixes within an hour, repeated orders refused on unverified devices, and sensitive changes from an unverified device without fresh email or recovery proof. Each rule keeps one active case per investor and adds later signals to it. High-severity or escalated cases pause orders and funding through the existing server guard (`ACCOUNT_REVIEW_HOLD`). Administrators review cases under Launch checks; closing or escalating needs a note, a case on the reviewer's own account must go to another administrator, and the review history is append-only. Evidence: `test/fraud-monitoring-migration.test.js` and the server tests. Read-only checks on the hosted project confirmed:
- Administrator-only access to cases and reviews.
- Both triggers are in place.
- Signed-in users can't call the internal functions directly.
- Sign-in records only the network prefix.
- The device status reports holds.

Remaining: verify the rules, hold and review on signed-in Preview accounts, and add a second administrator. With one administrator, a case on that administrator's own account can't be reviewed.

**1.I.5 Session management — 75%, 10 December 2026.** Account security lists each active Supabase Auth session with its device, browser, /24 (IPv4) or /48 (IPv6) network prefix, sign-in, last activity and expiry. Investors can end one session, sign out every other session, or remove a device and all of its sessions. Ending a session deletes it from Supabase Auth so it can no longer refresh. Order routes reject it immediately; an access token already issued remains usable for other reads until it expires, normally within an hour. Normal sign-out now uses Supabase's `local` scope, so signing out on one device no longer signs out the others. A password change still ends all sessions. Remaining (migration applied 10 December 2026): verify two signed-in browsers in Preview.

**1.I.6 Activity logs — 75%, 10 December 2026.** `kete_security_events` records sign-ins (method and device trust), new devices, verification requests, results and refusals, session and device revocation, sign-out, password changes, and passkey and authenticator changes. Each entry stores no email, password or full IP. Entries form a per-investor SHA-256 chain, and a trigger blocks updates and deletes, including by the table owner; entries are removed only when the Auth account is deleted. Browser-reported events are labelled separately from database-recorded ones. Investors read their own log; administrators can read all entries and recompute every chain under Launch checks. On the signed-in Preview (10 December 2026), sign-in and new-device events appeared in the investor's log with only a network prefix, and the administrator integrity check reported "Integrity verified: 2 events across 1 investor." Remaining: an approved retention period.

- [ ] Two-factor authentication
- [ ] Device verification
- [ ] End-to-end encryption
- [ ] Fraud detection
- [ ] Session management
- [ ] Activity logs

### J. Deposits and withdrawals

- [ ] Bank transfers
- [ ] Cards
- [ ] Mobile money
- [ ] Wallets
- [ ] Nigeria Paystack
- [ ] Nigeria Flutterwave
- [ ] Nigeria bank transfers

Test deposits and withdrawals per supported route. Confirm the named provider receives and disburses investment funds.

### K. Statements and documents

- [ ] Account statements
- [ ] Tax reports
- [ ] Dividend history
- [ ] Investment certificates
- [ ] PDF export

### L. Customer support

- [ ] Live chat
- [ ] Email
- [ ] Phone support
- [ ] AI assistant

## 2. Innovation features

- [ ] AI investment copilot with sourced explanations of market moves and historical context
- [x] Plain-English investing, including annual fee examples at a selected investment amount
- [ ] Portfolio health score
- [x] Goal-based investing for retirement, home purchase, education, emergency savings and relocation

## 3. Gaps to address

- [ ] What should I buy next? Use risk, age, goals and existing holdings in the workflow.
- [ ] Behavioural coaching and sell-time prompts during significant market declines
- [ ] Automatic portfolio health warnings and repair suggestions
- [x] Simple explanations for each investment type, including corporate bonds
- [x] Personal economic impact, including inflation's effect on purchasing power
- [ ] One-click diversification with conservative, balanced and aggressive plans
- [ ] Verified investor community with experience, strategy and optional returns

## 4. Next-generation features

- [ ] AI financial advisor
- [x] Goal-based wealth planning
- [ ] Portfolio health and repair
- [ ] Behavioural finance coach
- [x] Plain-language investment explanations
- [x] Personalized risk management
- [ ] Tax optimization suggestions
- [x] Scenario simulator with recurring contribution and time horizon inputs

**2.3 Portfolio health score (75%), 3.3 health warnings and repair suggestions (50%) and 4.3 portfolio health and repair (50%) — 10 December 2026.** `portfolio-health.js` scores each currency portfolio from 0 to 100 using four fixed, explainable checks:
- the largest holding (review above 20%, concern above 35%);
- effective number of holdings (1/HHI; review below 8, concern below 4);
- growth-asset share against the investor's stated risk band (Conservative 0–40%, Balanced 30–70%, Growth 50–100%, with a 15-point review margin);
- price coverage.

How the score is built:
- Weights use market value only when every holding in that currency is priced, and otherwise recorded cost.
- Checks without the data they need are excluded and explained rather than guessed.
- Currencies are never combined without a dated rate.
- Review prompts are neutral and name no investment to buy or sell. A disclaimer states the result is not personal advice.

Evidence: `test/portfolio-health.test.js` covers seven representative portfolios and HTML escaping. The local preview rendered a two-currency example with correct scores.

Remaining:
- 2.3: signed-in Preview acceptance.
- 3.3: model allocations and approved suitability review.
- 4.3: approved customer prices and broker holdings.

**3.2 Behavioural coaching and sell-time prompts (75%) and 4.4 behavioural finance coach (25%) — 10 December 2026.** `sell-coaching.js` calculates declines from figures the provider reports.

When questions appear:
- **Alpaca paper:** current price against the prior close and against the average entry price.
- **MyStocks:** valued, non-stale holdings against invested capital in USD.
- **Thresholds:** a fall of 5% or more in the session, or 20% or more below cost.
- **No prompt** is shown when a figure, its observation time or the position is missing.

What the prompt contains:
- the facts, with source and time;
- three neutral questions;
- a balancing statement that selling can be the right decision.

The prompt sits inside the existing review and adds no extra step, delay or confirmation. "Don't show these questions" turns it off and can be reversed.

Evidence:
- `test/sell-coaching.test.js` covers the calculations, missing data, neutral wording, escaping and the user control.
- The Alpaca server test covers the new broker fields.
- A local browser run of the real Alpaca ticket with a mocked paper account checked that:
  - buy orders show no prompt;
  - a 10% session fall shows the prompt;
  - the sale submits in one click with the prompt on or off;
  - the off setting is remembered.

Remaining:
- 3.2: signed-in Preview acceptance with paper positions.
- 4.4: goal-linked coaching.

**3.5 Personal economic impact — verified 10 December 2026 in Preview at commit `1658442`.** `/api/inflation` loads World Bank WDI annual CPI (`FP.CPI.TOTL`, 2010 = 100, CC BY 4.0) for the country of each supported currency (NGN, GHS, KES, ZAR, USD).
- It checks the indicator and country, and drops unpublished years.
- It retries once, caches publicly for a day, and returns a 502 error rather than guessing when the data can't be loaded.
- The Plan page shows the observed price change, the annual average, the cost now of goods bought earlier, and cash purchasing power between published years, with source and update date.
- A button can copy the latest annual rate into the assumption calculator.

Evidence:
- Preview showed Nigeria 2020–2025 as +184.0% (23.2% a year). NGN 100,000 then buys NGN 35,212.26 in 2020 money.
- The route returned live data for all five currencies. The US series currently ends in 2024 because 2025 is unpublished.
- `test/inflation-data.test.js` covers the calculations, validation and failure handling.

**3.6 One-click diversification — 75%.** `model-allocations.js` defines conservative (25% growth), balanced (55%) and aggressive (80%) asset-class plans inside the health check's risk ranges.
- No plan is offered without a risk profile.
- A plan riskier than the investor's band needs explicit acknowledgement before amounts are shown.
- The portfolio page shows current and target shares and the amount per asset class to match, in each currency.
- One-step execution stays gated until the brokerage approves basket orders.

Evidence: `test/model-allocations.test.js`. Remaining: signed-in Preview acceptance and provider basket-order approval.

**4.6 Personalized risk management — 100%, verified 10 December 2026.** `risk-limits.js` lets investors set three limits per account: largest holding share, stocks-and-ETF share, and fewest holdings per currency. Suggested values come from the stated risk band and sit inside the health check's ranges.
- Breaches are checked per currency, using market value when every holding is priced and recorded cost otherwise.
- Breaches appear in the limits panel and in an in-app alert above the portfolio. The investor can turn the alert off, and no external notification is sent.
- Migration `20261210154505_investor_risk_limits` adds an owner-only table with column grants, range checks and an `updated_at` trigger. It was applied to the hosted project on 2026-12-10 after owner approval. Read-only checks there confirmed row-level security, the four owner policies, the column grants, no anonymous access, and that the trigger function can't be called directly.
- If the table is ever missing, the panel says saving needs a database update. A load failure disables saving rather than overwriting unseen limits.

Evidence:
- `test/risk-limits.test.js` covers validation, breaches, the cost fallback, alert switching and escaping.
- `test/risk-limits-migration.test.js` covers isolation, validation, removal and cascade on account deletion.
- A local browser run checked save, alert, alerts off, removal, a failed save and the pending-database state.

**3.1 What should I buy next? — 50%.** `next-contribution.js` splits new money across asset classes toward the selected model plan.
- Each underweight class receives a share of the money in proportion to its shortfall. Nothing is sold, and the amounts add up exactly.
- An empty portfolio follows the plan mix.
- The plan's suitability gate applies: no risk profile means no suggestion, and a riskier plan needs acknowledgement.
- Saved goals in the same currency add neutral horizon notes: an emergency fund's progress, and goals due within 24 months.
- Kete does not collect age, so goal dates stand in for the time horizon.
- Disclosures cover non-personal advice, no named investments and country differences.

Evidence: `test/next-contribution.test.js` and a local browser run. Remaining: broker-verified holdings and compliance approval.

**4.7 Tax-aware investing — 25% (foundation only).** `tax-lots.js` builds first-in, first-out purchase lots from recorded trades.
- Fees are included in lot cost and deducted from sale proceeds.
- Each lot shows days held and an unrealized result at the latest delayed quote. When no quote exists it says "Price unavailable".
- Sales that exceed the recorded purchases are flagged.
- The panel says the portfolio totals use weighted average cost, and that the method, holding periods and allowances depend on the country.
- No tax rate or suggestion is applied.

Evidence: `test/tax-lots.test.js` and a local browser run with figures checked by hand. Remaining: professional review per country, and lots supplied by the broker.

**1.K.5 PDF export — 50%.** `account-statement.js` builds a dated statement from the investor's recorded trades.
- It covers opening and closing positions, period activity, and per-currency totals (bought, sold, fees, realized result, cost basis).
- Realized results come from the same weighted-average ledger as the portfolio, and a test checks they match.
- Periods are UTC calendar days, inclusive, up to ten years, and can't end in the future.
- Investors save it as a PDF through the print dialog (print styles show only the statement) or download a CSV.
- The CSV has a byte-order mark, quotes fields correctly, and neutralizes spreadsheet formulas.
- The statement is built in the browser from rows that row-level security limits to the investor, so nothing is sent to a server.
- It says it is not a broker statement.

Evidence: `test/account-statement.test.js` and a local browser run. Remaining: provider-issued statements, a print-preview pagination check, and signed-in Preview acceptance.

**Signed-in Preview acceptance, 10 December 2026** (owner's administrator account, bundle `CeVMoJ5D`):
- **Goals (2.4 / 4.2, now 100%).** One test goal of each of the five types was created in five currencies. Monthly estimates matched a manual calculation (KES 180,000 over 7 months = 25,714.29; USD 49,000 over 157 months, rounded up = 312.11). An edited saved amount persisted after reload. All five goals were deleted, and the database confirmed none remain.
- **Risk limits (4.6, now 100%).** Suggested limits were saved, edited to 25% and reloaded, then removed. The database confirmed no row remains. After the owner recorded a test buy of 100 MTNN at NGN 200 and saved the conservative suggestions, the alert and the limits panel listed all three breaches. These were 100% in one holding (over 15%), 100% in stocks and ETFs (over 40%), and 1 holding (under 8).
- **Purchase records and statement with a real trade (4.7 / 1.K.5).** The lot showed 100 units at NGN 200.00, a cost of NGN 20,000.00, an unrealized NGN 56,850.00 at the delayed MyStocks sandbox price and 9 days held. The statement showed 1 trade, NGN 20,000 bought, and a closing cost basis of NGN 20,000.
- **Model plans (3.1 / 3.6).** Acceptance found the panel hidden for an empty portfolio. It now lets investors without holdings plan a first deposit in a supported currency (commit 4017622). With no risk questionnaire, the suitability gate correctly showed no plan. The questionnaire wasn't filled in for the owner, to avoid saving invented answers to a real profile.
- **Statement (1.K.5).** A signed-in statement showed the holder's name, the period, the not-a-broker-statement notice, and correct empty states.
- **Security (1.I.4 to 1.I.6).** Account security listed sessions with /24 prefixes, the new unverified device and the logged events. The fraud review queue loaded from the hosted tables with no cases, and the activity-log integrity check passed.

**1.L.4 AI assistant — 50%, 10 December 2026.** `help-centre.js` adds a Help centre at `#help`, linked from the footer of every page, signed in or not. The assistant answers only from 15 reviewed Kete help articles. Each answer names its source article, review date and where in Kete it applies. It declines investment advice ("should I buy…", "recommend…"), sends withdrawals, deposits, orders, identity and dividend questions to the investor's provider, and says it has no reliable answer, with suggested articles, instead of guessing. The investor's question is never rendered as HTML. `test/help-centre.test.js` covers 15 routed questions, 5 advice refusals, 4 provider routes and the handoff cases. Update: the owner set the support mailbox to accounts@ketecapital.com, now the handoff contact (overridable with `VITE_SUPPORT_EMAIL`); 1.L.4 is at 75% and 1.L.2 at 25% until the owner confirms who answers it and a test message is delivered. A model-backed assistant would need the owner's choice of provider and data-handling approval.

**Portfolio refresh keeps in-progress input, 10 December 2026.** Found during signed-in acceptance: prices arriving after the page loads rebuilt the portfolio and cleared typed values. `preserve-inputs.js` now keeps edited risk limits, the new-money amount, an open statement and expanded purchase lots across refreshes, while a save or removal still shows the stored values. Test trade and limits used for acceptance were deleted through the app afterwards (trade deletion verified signed-in), and the database shows 0 trades, 0 risk limits and 0 goals.

**Production on ketecapital.com, 10 December 2026.** `main` now carries the tested build (PR #1). Production is served at https://www.ketecapital.com: the apex redirects to www with a 308, the HTTPS certificate is issued, and the Spaceship MX and SPF records for accounts@ketecapital.com are unchanged. The live build has `VITE_KETE_PASSKEY_ORIGIN` = https://www.ketecapital.com, and the passkey sign-in option shows. The market-data gate holds: Explore says public display approval is required. Device verification worked end to end on the live domain. A link opened in a different browser was refused. A link opened in the same Chrome browser verified the device (device_verified at 21:06:41 UTC), confirming that the Supabase Auth redirect URLs accept the www origin. Lost-device removal also passed on production: removing the unverified browser marked it revoked (21:33:43 UTC) and ended its session, and the verified device's session stayed active.

**3.3 Review prompts connected to model plans — 75%, 10 December 2026.** When the health check flags the risk-profile mix or the spread for review, each affected currency now shows a "Compare with your plan" note. It covers the plan matching the investor's own risk band, its growth share against the investor's, and the two largest asset-class differences, measured by market value or recorded cost as labelled. A button opens that plan in Model plans with the currency selected. No link appears without a risk profile or when both checks are in range. The wording names asset classes only, never an investment or a trade. `test/plan-review-link.test.js` covers a single stock under a conservative profile, an in-range portfolio, a missing profile, multi-currency isolation and the recorded-cost fallback. A browser check confirmed that the button switches the plan selector from Aggressive to Conservative and shows the gap table. Remaining: compliance approval of the wording and suitability scope.

**Email from ketecapital.com through Resend, 10 December 2026.** The owner added ketecapital.com to Resend (Ireland region). Its DKIM (`resend._domainkey`), return-path MX and SPF (`send`) and DMARC (`_dmarc`, `p=none`) records are published in Spaceship, and Resend reports the domain verified. The Spacemail MX and SPF records for accounts@ketecapital.com are unchanged. Supabase Auth now sends through Resend SMTP with a sending-only key that the owner entered directly. A device verification email requested on www.ketecapital.com at 22:51 UTC arrived from "Kete Capital", which replaces Supabase's built-in sender for sign-up, recovery and verification emails. Remaining for 1.L.2: who answers accounts@ketecapital.com, the promised response time, and a test message to that mailbox.

MyStocks broker connection (11 December 2026): built against the MyStocks Partner API v1 OpenAPI 3.1 contract. `api/broker.js` opens one sub-account per investor, blocks quotes and orders until MyStocks reports KYC `VERIFIED`, submits quote-confirmed orders once with recovery by reference, reads and cancels orders; writes need a verified device. `api/_mystocks-broker.js` chooses Sandbox on the Preview branch and Live only in Production with `MYSTOCKS_LIVE_ENABLED=true` and a `pk_live_` key, and builds KYC assertions only from an identity-provider result. `api/mystocks-webhook.js` verifies `x-mystocks-signature` over the raw body and records each delivery once. Tests: `test/broker-connection.test.js` (7). The `kete_broker_events` table was applied with the owner's approval on 11 December 2026 as hosted version 20261211000702 (RLS on, read-only for investors and administrators, no new security advisor findings); switch-on steps are in `BROKER_GO_LIVE.md`.

Broker downtime handling (11 December 2026): `api/_broker-health.js` reads MyStocks' own status feed (`GET /sla`) and pauses new accounts, quotes and orders during a major outage, an outage of a trading-related service, a P0/P1 incident or a maintenance window; cancelling stays available, nothing is queued and nothing is routed to another broker. An unreachable status feed does not invent an outage. The admin test workspace shows the notice. `api/_brokers.js` lists brokers by market: MyStocks (12 African exchanges) and Alpaca (US markets, off until a Broker API agreement). Tests: `test/broker-health.test.js` (4).

Invest page (11 December 2026): `invest-workspace.js` (route `#invest`, nav "Invest") lets a signed-in investor open their own MyStocks account, see MyStocks-reported cash, buying power, holdings and orders with their times, choose an orderable stock, get a price and fee, confirm once, recover an unconfirmed order by its reference and cancel waiting orders. Trading stays closed until MyStocks reports the identity verified; the sandbox shows a test-money notice and virtual funding, Live shows neither; MyStocks incidents show the pause notice. Tests: `test/invest-workspace.test.js` (4); browser walk-through of open, quote, confirm and cancel with stand-in replies.

Invest page acceptance on Preview (11 December 2026): the owner's admin account verified its Chrome device by email link (security log: `device_verified` 21:11:09 UTC, after `order_blocked_unverified_device` on `broker_open` at 21:02 and 21:04 showed the device gate working), then opened its own MyStocks sandbox sub-account from the Invest page. MyStocks reported the account active with identity not yet verified at 22:13 local time; the order ticket stayed closed pending a KYC assertion, as designed. The owner then added $1,000 of virtual funds from the Invest page and MyStocks reported the new balance.

For a feature listed in more than one section, link to shared implementation and evidence when it satisfies both entries. Check each entry against its specific scope.

## Preview verification outside launch sign-off

- 8 December 2026, Vercel Preview at commit `8667ea6`: verified the signed-in Providers page automatically returns Alpaca IEX prices, searching Microsoft returns MSFT, MyStocks remains visible, and the launch checklist is absent from Providers.
- Internal provider launch checks are at the admin-only `#operations` route.
- 8 December 2026, Preview at `086e894`: confirmed the simulator updates from NGN 9,000,000 at 15 years to NGN 1,200,000 at two years, with each year's contributions visible. Calculation tests also cover compound returns, losses and invalid inputs.
- The same Preview displayed the signed-in risk questionnaire and loaded the investor's saved-profile state. Supabase tests exercised all three scoring bands, validation, owner reads and writes, and cross-account isolation in a rolled-back transaction. A full save-and-reload test with a dedicated Preview account is still open.
- The same Preview handled an expired signup link and opened the resend form from sign-in. Public email delivery still requires a confirmation round trip with a non-team account.
- Portfolio valuation tests cover currency separation, realized and unrealized results, session movement, asset allocation, and missing or mismatched quotes. Approved provider prices and brokerage balance reconciliation still require end-to-end coverage.
- The admin Preview `#checklist` route presents all 102 items in order. Each item has a progress stage and an acceptance step. The completion stage requires an explicit verified checkbox in this file.
- Supabase rollback tests passed for private goals and watchlist collections, including cross-account isolation. Deleting a watchlist collection retains its investments, notes and review dates under Unfiled.
- Automated tests cover annual fund expenses, goal progress, inflation, six chart windows and four indicators, and the Alpaca paper order API. Approved live order and market-data checks remain open.
- 8 December 2026, Preview at `1af2a5c`: all 102 checklist rows render and can be searched and filtered. All seven Field notes explainers expand with their source links. Annual expenses recalculate for edited amounts, currencies, and a zero expense ratio.
- The same Preview verified MSFT charts for all six windows and all four indicator overlays. It loaded the Alpaca paper account and reviewed a one-share MSFT test order. Paper submission and fill reconciliation require a separate provider acceptance test.
- The same Preview loaded private Watchlists and displayed all five wealth goal categories. At 10% assumed inflation over two years, its calculator showed NGN 82,644.63 buying power for NGN 100,000 and NGN 121,000 as the estimated future cost. Working with official dated inflation inputs and full account-based goal and watchlist tests remains open.
- 8 December 2026, Preview at `e33bd78`: an isolated test investor saved all five risk answers, received the Growth band, reloaded the page, and recovered the same answers and band after signing out and signing in again. Database rollback tests had previously verified all bands, answer validation and cross-account isolation.
- 8 December 2026, Preview at `86d37f2`: two buys and a partial sale in an isolated account produced NGN 180 in realized profit after trade fees, NGN 765 in remaining cost basis, and recorded-cost allocation of 66.7% stocks and 33.3% ETFs. The monthly result and recorded fee columns matched the trade records. Live quotes and provider cash reconciliation remain open.
- Items 1.C.1–1.C.9 remain open for licensed feed access and customer-display verification. Sandbox API access can validate integration behavior, while the data agreement needs to cover customer display, derived use and the applicable exchanges. [MyStocks redistribution rights](https://partners.mystocks.africa/partners/docs/market-data-redistribution)
- 8 December 2026, Preview at `e416d21`: an administrator searched the MyStocks company directory, opened Safaricom PLC (SCOM.KE, NSE), and saw the provider’s business summary and attribution. The workspace identifies missing market-cap currency and dates. Management, full financial statements, and dated ratio coverage require additional sources. [MyStocks company research](https://partners.mystocks.africa/partners/docs/company-intelligence)
- The subsequent MyStocks virtual account request failed to connect in Preview. The retry did not reach a usable account, quote, or submission screen. Paper- and live-provider acceptance remain open.
