// Keep each group in the order of its checkboxes in KETE_FEATURE_CHECKLIST.md.
export const checklistMilestones = {
  '1A': [
    [100, 'A new test investor received and used the Spacemail confirmation link, signed in with a password, and accessed their private Kete profile.'],
    [50, 'Investors can save a private request and track its status. Connect the approved provider, then verify review, rejection, retries and the MyStocks handoff.', 'Approve Kete’s identity verification provider and authorize its test workspace.'],
    [0, 'Integrate consent, document and liveness checks. Verify matching, mismatch and manual review.', 'Enable identity document and liveness checks with the selected provider.'],
    [0, 'Verify BVN name and date-of-birth matches and mismatches using provider test identities.', 'Enable Nigeria BVN verification with the selected provider.'],
    [0, 'Verify NIN matches, mismatches and unavailable records using provider test identities.', 'Enable Nigeria NIN verification with the selected provider.'],
    [0, 'Test clear results, possible matches and escalation using the screening provider’s test cases.', 'Authorize sanctions and PEP screening and identify who will review flagged cases.'],
    [100, 'A dedicated Preview investor saved five answers, received a risk band, and recovered both after signing out and back in.'],
    [50, 'Passkey enrollment, sign-in and credential removal are integrated and limited to the configured HTTPS origin. Verify them on the launch domain, including password recovery and cancelled device prompts.', 'Connect the Kete sign-in domain in Spaceship and authorize passkeys for that origin in Supabase.']
  ],
  '1B': [
    [75, 'MyStocks sandbox compares the holdings value and wallet with the broker’s reported total. Verify live customer values against broker records and the approved quote feed.', 'Confirm customer access for the licensed brokerage and market data feeds.'],
    [75, 'MyStocks test accounts reconcile dated investment gain or loss after external cash flows. Verify a completed trading day with licensed customer data, fills and corporate actions.', 'Confirm the approved customer feed includes prior closes and corporate actions.'],
    [75, 'Recorded realized gains account for fees. MyStocks test accounts also reconcile overall investment results across their available history. Verify all components against licensed broker statements.'],
    [75, 'Recorded-cost allocation passed in Preview. The MyStocks test allocation uses reconciled USD holding values and cash. Verify asset classifications and exposure against licensed broker statements.'],
    [75, 'MyStocks Preview shows wallet cash, buying power, available withdrawals, open buy escrow and scheduled settlements. Reconcile live balances and pending withdrawals with broker statements.', 'Authorize customer account and cash-balance access with the licensed brokerage.'],
    [75, 'Monthly realized results passed in Preview. MyStocks also supplies a cash-flow-adjusted performance chart and dated valuation records. Compare a period with transfers and trades against live broker statements.']
  ],
  '1C': [
    [75, 'Administrator Preview displays delayed MyStocks prices by exchange and currency, with source timestamps and correctly scaled daily moves. Verify the licensed live customer feed.', 'Confirm end-user display rights and live stock feed coverage.'],
    [75, 'Vercel Preview displayed delayed ETF prices, quote times and session changes for exchange-qualified listings. Unavailable prices are identified. Verify the licensed live customer feed.', 'Confirm licensed live ETF coverage for customer display.'],
    [50, 'The private MyStocks catalogue shows bond prices per unit, coupon rates and maturity. Verify clean and dirty pricing, yield basis and timestamps with the approved fixed-income feed.', 'Confirm fixed-income customer display rights and a provider with timestamped market valuations.'],
    [50, 'Kete displays dated ECB reference rates and clearly identifies calculated cross-rates. Verify live currency quotes, including NGN and KES, and reconcile executable rates with the funding provider.', 'Confirm a production FX feed covering Kete’s launch currencies.'],
    [0, 'Connect an entitled index feed and verify official levels, venue hours and last-close fallback for all four benchmarks.', 'Approve customer display rights for the index feed.'],
    [0, 'Reconcile S&P 500 index values and session movement against the entitled S&P DJI feed.', 'Confirm S&P DJI or approved vendor coverage for app display.'],
    [0, 'Use the Nasdaq Composite (COMP) as the broad-market Nasdaq benchmark. Verify levels and session movement from the entitled feed.', 'Confirm Nasdaq Composite display rights through GIDS or an approved vendor.'],
    [0, 'Verify NGX All-Share Index levels and market dates from an NGX-authorized feed.', 'Confirm NGX All-Share Index customer display rights.'],
    [0, 'Verify FTSE 100 values, session movement and close handling against the licensed FTSE Russell feed.', 'Confirm FTSE 100 customer display rights.']
  ],
  '1D': [
    [75, 'Preview stock listings open the exact MyStocks issuer profile and its source-labelled business summary. Confirm customer display rights and issuer coverage across launch exchanges.'],
    [0, 'The MyStocks company profile omits management. Connect authoritative officer and director records with role dates and source links.', 'Approve coverage for structured management records or designate an issuer disclosure review owner.'],
    [75, 'Microsoft annual revenue in Preview matched its SEC filing. Verify African coverage and additional reporting taxonomies.', 'Confirm the African financial statements source.'],
    [75, 'Microsoft annual net income in Preview matched its SEC filing. Tests preserve losses and amendments. Verify African issuer coverage.', 'Confirm the African financial statements source.'],
    [50, 'MyStocks supplies an undated market-cap amount. Verify a quote with currency and observation time, or reconcile shares outstanding with an approved share price.', 'Confirm a licensed market capitalization source with currency and timestamps.'],
    [75, 'Preview displayed six Microsoft annual income statement lines from its SEC filing. Verify African reporting coverage.', 'Confirm the African financial statements source.'],
    [75, 'Preview displayed seven Microsoft balance-sheet lines and matched its reported totals. Verify African reporting coverage.', 'Confirm the African financial statements source.'],
    [75, 'Preview displayed four Microsoft cash flow lines from the annual SEC filing. Verify African reporting coverage.', 'Confirm the African financial statements source.'],
    [50, 'MyStocks displays reported P/E. Verify earnings basis and the quoted-date price against the licensed feed.', 'Confirm the licensed price and earnings coverage for P/E.'],
    [0, 'Calculate P/B from a verified market capitalization and reported book equity. Preserve their separate dates and withhold results for non-positive equity.', 'Confirm a licensed market capitalization source.'],
    [75, 'Preview calculated Microsoft annual return on equity from the SEC filing. Verify additional issuer coverage.', 'Confirm the African financial statements source.'],
    [50, 'The test feed calculates trailing paid cash yield from verified same-currency amounts and a dated quote. It identifies the inclusion of any special cash payments and withholds incomplete cases.', 'Confirm the licensed dividend history and quote feed for customer display.'],
    [50, 'Debt-to-equity calculation tests passed. Microsoft’s Preview result was withheld because the required borrowing tags were incomplete. Verify more issuers and debt definitions.', 'Confirm the African financial statements source.']
  ],
  '1E': [
    [75, 'MyStocks Preview displayed the latest Safaricom day with its observation count and sparse sampling cadence. Verify licensed customer coverage.', 'Confirm chart display and historical-data rights for customer use.'],
    [75, 'Safaricom displayed 13 hourly observations in Preview. Verify trading-week and holiday handling on approved feeds.'],
    [75, 'Safaricom displayed 23 daily observations in Preview. Compare the month against the approved customer feed.'],
    [75, 'Safaricom displayed 65 daily observations in Preview. Verify date boundaries on approved feeds.'],
    [75, 'Safaricom displayed 280 daily observations after the provider-range fix. Verify price adjustments on approved feeds.'],
    [75, 'Safaricom displayed 261 weekly observations after the provider-range fix. Verify approved feed coverage for newly listed instruments.'],
    [75, 'Safaricom displayed RSI in Preview and the formula tests passed. Verify the approved customer-feed warm-up.'],
    [75, 'Safaricom displayed MACD in Preview and the formula tests passed. Verify licensed customer feed values.'],
    [75, 'Safaricom displayed the moving average in Preview and formula tests passed. Verify the licensed feed lookback.'],
    [75, 'Safaricom displayed Bollinger Bands in Preview and formula tests passed. Verify approved feed values.']
  ],
  '1F': [
    [75, 'MyStocks filled a one-unit ABG.ZA simulated buy in Preview. The portfolio matched broker cash and holdings. Verify the licensed live flow after approval.', 'Provide the broker’s live approval and allow-listed account access once available.'],
    [50, 'MyStocks showed the ABG.ZA holding but rejected the virtual sell quote for insufficient units. Confirm provider sell eligibility, then verify execution and settlement.', 'Ask MyStocks to confirm why a filled sandbox holding was unavailable for sale.'],
    [0, 'Verify customer consent, cancellation, funding, and retries with a provider supporting recurring orders.', 'Confirm the licensed broker’s recurring investment and direct funding capabilities.'],
    [75, 'Verified a MyStocks simulated market buy and its trade receipt. Automated checks cover reference-based recovery after a lost response. Verify closed markets and the approved live flow.'],
    [50, 'Paper limit tickets and scoped cancellation pass automated checks. Verify broker acceptance, cancellation and fills, then test the approved live flow.'],
    [50, 'Verify paper stop triggers and execution. Verify the live provider handles gaps and cancellation correctly.'],
    [50, 'Verify paper take-profit orders and paired exit cancellation. Run the live provider acceptance check.']
  ],
  '1G': [
    [100, 'Verified in Preview. Saved a listed bond from Explore, reopened it after reload, and confirmed removal in Explore.'],
    [100, 'Verified in Preview. Created and renamed a list, moved a saved investment, and confirmed the investment returned to Unfiled when the list was deleted.'],
    [100, 'Verified in Preview. Saved a research note and review date on a listed bond and confirmed both survived reload.']
  ],
  '1H': [
    [50, 'Private price targets persist across sessions. Tests cover pause, deletion, account isolation and comparison against recent matching quotes. Complete scheduled evaluation, duplicate suppression and delivery retries.', 'Provide market-data permission that covers customer-facing threshold alerts.'],
    [50, 'The private watchlist calendar reads MyStocks declarations and shows ex-dates and payment dates for matched listings. Verify date changes, investor entitlements and scheduled delivery.', 'Confirm that Kete may show and send customer-facing dividend notices.'],
    [0, 'Integrate issuer-confirmed future release dates, then verify time zones and rescheduled releases. Filings cover releases once published.', 'Confirm an earnings calendar provider with licensed coverage for the launch markets.'],
    [50, 'The private watchlist calendar matches saved bonds to their MyStocks contractual maturity dates. Verify amended maturities, settlement and scheduled reminders.', 'Confirm customer use rights for the fixed-income calendar.'],
    [50, 'Private research shows attributed MyStocks news for the exact listing. Verify saved-investment subscriptions, alert preferences, one delivery per story and recovery after delivery failures.', 'Confirm permitted customer display and notification use of MyStocks or another licensed news feed.']
  ],
  '1I': [
    [50, 'Authenticator setup, challenge and protected-data rules passed automated checks. The pending database change now covers all 16 private tables (a test keeps it equal to the hosted list) and has a tested undo; a test confirms password-only sessions of opted-in investors are blocked, investors without an authenticator are unaffected, removing a lost factor restores access, and the undo restores access. The owner approved it and it was applied to the hosted project on 10 December 2026 as 20261210221918: 16 rules are in place, and the owner’s password session still reads its records. The app feature stays off. Remaining: switch it on in Preview and run the test-account check in MFA_ROLLOUT.md.', 'Set VITE_KETE_AUTHENTICATOR_ENABLED=true for Preview only, then complete the test-account check with a separate test account.'],
    [75, 'A new browser starts unverified; a one-time emailed link opened in that same browser verifies it, and order and funding routes refuse unverified devices. 39 database checks and server tests cover forged trust, stale links, other browsers and revocation. The migration is applied to the hosted project. On 10 December 2026 on production (www.ketecapital.com), the owner signed in from a new browser, which started unverified. A link opened in a different browser left it unverified, and a link opened in the same Chrome browser verified it, recorded as device_verified in the security log. The owner then removed the other, unverified browser in Account security: it was marked revoked (device_revoked logged at 21:33:43 UTC) and its session ended, while the verified Chrome device kept its session. Remaining: a blocked order once order routes exist.'],
    [75, 'DATA_PROTECTION.md maps stored data, encryption in transit and at rest, and key custody. Tests and a post-build bundle check confirm HTTPS-only connections, server-only credentials and uncached signed-in responses. A hosted column inventory found no regulated identifiers. Remaining: owner and provider attestations.', 'Enable Supabase SSL enforcement, record Supabase and provider at-rest encryption attestations, rotate the Alpaca paper credential shared in chat and decide HSTS preload for the launch domain.'],
    [75, 'Five rules on the security log open deduplicated cases for an administrator queue. High-severity or escalated cases pause orders and funding until a second administrator closes them with a note. PGlite tests cover identity abuse, unusual activity, escalation and data boundaries. Migration 20261210155613_fraud_monitoring is applied to the hosted project; read-only checks confirmed admin-only access, the triggers and the revoked internal functions. Remaining: verify the rules, hold and review on signed-in Preview accounts.', 'Name at least one more administrator to review fraud cases; with one administrator, a case on that administrator’s own account cannot be reviewed.'],
    [75, 'Account security lists every Supabase session with device, network prefix, sign-in, activity and expiry times. Investors can end one session, all other sessions or a whole device. Sign-out now ends only the current session. Database checks cover isolation and revocation. The migration is applied. Verify two signed-in browsers in Preview.'],
    [75, 'Sign-ins, device, session, password, passkey and authenticator events are written to an append-only, per-investor hash chain. On the signed-in Preview (10 December 2026) the sign-in and new-device events appeared in the investor log, stored only a network prefix, and the administrator integrity check reported the chain intact. Remaining: an approved retention period.', 'Approve how long security activity entries are retained.']
  ],
  '1J': [
    [25, 'Connect broker-issued bank transfer instructions and payout tracking. Reconcile deposits, reversals, and withdrawals by reference.'],
    [0, 'Enable provider-hosted card funding and supported payout routes. Test authentication, disputes, failures, and reconciliation.'],
    [0, 'Connect broker-approved mobile money rails for supported countries. Verify receipts, reversals, and payouts.'],
    [25, 'Show provider-owned wallet balances, activity, and withdrawals. Verify Kete’s records against provider reconciliation.'],
    [0, 'Confirm broker-approved Paystack arrangements. Test hosted payments, authenticated events, and settlement to the provider.'],
    [0, 'Confirm broker-approved Flutterwave arrangements. Test hosted payments, authenticated events, and settlement to the provider.'],
    [25, 'Verify Nigerian bank transfer details, identity matching, payment references, and withdrawals with the licensed provider.']
  ],
  '1K': [
    [25, 'Fetch official provider statements and verify balances, fills, fees, and secure access by reporting period.'],
    [0, 'Connect provider tax records and verify currency, jurisdiction, tax year, and amended statements.'],
    [0, 'Reconcile dividend payments with provider records, including withholding tax and currency.'],
    [0, 'Connect issuer or custodian certificates and verify document ownership and authenticity.'],
    [50, 'Investors create a dated statement of their recorded trades: opening and closing positions, activity and per-currency totals that match the portfolio ledger. It prints to PDF and downloads as a spreadsheet-safe CSV. It is built on the device from rows only the investor can read, and is labelled as not a broker statement. Remaining: provider-issued PDF statements, a print-preview check of pagination, and signed-in Preview acceptance.']
  ],
  '1L': [
    [0, 'Connect staffed chat with routing, hours, and conversation history. Verify escalation to an agent.'],
    [50, 'Kete account emails now go out from ketecapital.com through Resend (domain verified with DKIM, SPF and DMARC; Supabase Auth uses Resend SMTP), and a device verification email requested at 22:51 UTC on 10 December 2026 arrived from Kete Capital. Support mailbox accounts@ketecapital.com is set as the help centre contact. The domain receives mail through Spacemail (MX and SPF records published). Ticket intake, response times and delivery still need to be verified with whoever answers it.', 'Name who answers accounts@ketecapital.com, the response time to promise, and send a test message to confirm delivery.'],
    [0, 'Provision staffed phone support and verify call routing and fallback during closed hours.'],
    [75, 'Help centre at #help, linked from every page footer. It answers only from 15 reviewed Kete articles, names the source article and where it applies, declines investment advice, sends money, order and identity questions to the provider, and hands off rather than guessing. Handoff now points to accounts@ketecapital.com.', 'Confirm the mailbox is staffed so a handoff reaches a person.']
  ],
  '2': [
    [0, 'Connect licensed news, fundamentals, and historical data. Verify citations, uncertainty, and unsupported explanations.'],
    [100, 'Preview verified ₦150 annually on ₦100,000 at 0.15%, plus edited amounts, currency changes, and zero fees.'],
    [75, 'The portfolio page scores each currency 0–100 from four fixed checks: largest holding, effective spread, growth share against the stated risk band, and price coverage. Each check shows its measured value and reason. Tests cover concentration, missing data and multi-currency cases. Verify on a signed-in Preview account.'],
    [100, 'Verified on the signed-in Preview on 10 December 2026: one goal of each of the five types was created in five currencies, the monthly estimates matched a manual calculation, an edited saved amount persisted after reload, and all five goals were deleted (confirmed in the database).'],
  ],
  '3': [
    [50, 'New money is split across asset classes toward the investor’s plan, without selling and with an exact total. Saved goals add horizon notes; goal dates stand in for age, which Kete does not collect. Suitability gates and country disclosures are included. Remaining: broker-verified holdings and compliance approval of the suitability workflow.', 'Have compliance approve the suitability workflow and recommendation wording for each launch country.'],
    [75, 'Alpaca paper and MyStocks sell reviews show neutral questions after a provider-reported fall of 5% or more from the prior close, or 20% or more below cost, with source and time. The sale still submits in one click, and investors can turn the questions off. Verify with live paper positions in the signed-in Preview.'],
    [50, 'Concentration, spread and risk-band mismatch rules produce neutral review prompts. Seven representative portfolios pass tests, including single stocks, all-bond growth, near-band edges, unpriced and multi-currency cases. When the mix or spread needs review, the health check compares that currency with the plan for the investor’s own risk band, names the two largest asset-class differences, and opens that plan. It never names an investment or tells the investor to trade. Remaining: approved suitability review.', 'Have compliance approve the review-prompt wording and suitability scope (shared with 4.1).'],
    [100, 'Preview verified all seven sourced explainers, including corporate bonds, debentures, mutual funds, and Treasury bills.'],
    [100, 'Verified in Preview at commit 1658442. Plan loads Nigeria’s World Bank annual CPI through /api/inflation (last updated 2026-11-11) and shows a 184.0% price change from 2020 to 2025 (23.2% a year). NGN 100,000 then buys NGN 35,212.26 in 2020 money. Source and date are shown, and the five currencies were tested.'],
    [75, 'Conservative, balanced and aggressive asset-class plans each sit inside their risk band’s growth range. The suitability check requires a risk profile and acknowledgement for a riskier plan, then shows per-currency amounts to match. One-step basket execution stays gated pending provider approval. Verify on a signed-in Preview account.', 'Have the brokerage approve basket or multi-order execution for Kete customers before plans can be placed in one step.'],
    [0, 'Build opt-in identity verification, selective profile disclosure, moderation, and verified performance sharing.']
  ],
  '4': [
    [0, 'Obtain compliance sign-off for the advice scope. Verify grounded outputs, disclosures, human review, and suitability restrictions.'],
    [100, 'Verified on the signed-in Preview on 10 December 2026: private goals across all five categories were created, edited, reloaded and deleted, and their progress and monthly savings figures tracked correctly.'],
    [50, 'Risk diagnostics and neutral repair prompts run on recorded holdings and the saved risk profile, falling back to recorded cost when prices are unavailable. Verify them with approved customer prices and broker holdings.'],
    [50, 'Sell-time coaching on verified declines and goal-linked horizon notes are in place: emergency-fund progress and goals due within 24 months. Remaining: coaching triggered by dated market events and signed-in Preview acceptance.'],
    [100, 'Preview verified expandable explanations with an example, key terms to check, and source links for each investment type.'],
    [100, 'Verified on the signed-in Preview on 10 December 2026, migration 20261210154505. Limits were saved, edited, reloaded and removed, confirmed in the database. With a recorded 100-unit MTNN holding and the conservative suggestions (15%, 40%, 8 holdings), the in-app alert and the limits panel listed all three breaches by market value. No external notification is sent.'],
    [25, 'FIFO purchase lots are built from recorded trades and shown on the portfolio: cost per unit with fees, days held, unrealized result at the latest delayed quote, and how each sale was matched. Sales without enough recorded purchases are flagged. No tax rate, eligibility rule or optimization suggestion is applied. Remaining: jurisdiction rules after professional review, plus broker-supplied lots.', 'Engage a tax professional for each launch country to define lot method, holding-period and allowance rules before any tax suggestion is shown.'],
    [100, 'Verified in Preview with monthly contributions, an editable horizon, and a year-by-year breakdown.']
  ]
};
