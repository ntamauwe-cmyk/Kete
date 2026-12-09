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
    [50, 'The U.S. issuer revenue flow preserves fiscal dates, currency and original filing links. Verify the live SEC connection and African issuer coverage.', 'Authorize the Kete contact used by SEC automated requests and confirm the African financial statements source.'],
    [50, 'The U.S. issuer flow preserves filed annual net income, losses, reporting periods and amendments. Verify an issuer against the live SEC connection and add African coverage.', 'Authorize the contact for SEC requests and confirm the African financial statements source.'],
    [50, 'MyStocks supplies an undated market-cap amount. Verify a quote with currency and observation time, or reconcile shares outstanding with an approved share price.', 'Confirm a licensed market capitalization source with currency and timestamps.'],
    [50, 'The annual SEC income statement selects comparable tagged line items from one filing and links the full original. Complete live acceptance and African financial reporting coverage.', 'Authorize the SEC contact and confirm the African financial statements source.'],
    [50, 'The SEC workspace shows annual balance sheet facts from the same date and filing and checks reported assets against liabilities and equity.', 'Authorize the SEC contact and confirm the African financial statements source.'],
    [50, 'The SEC workspace shows reported operating, investing and financing cash flow from the same filing. Test against live original statements and add African source coverage.', 'Authorize the SEC contact and confirm the African financial statements source.'],
    [50, 'MyStocks displays reported P/E. Verify earnings basis and the quoted-date price against the licensed feed.', 'Confirm the licensed price and earnings coverage for P/E.'],
    [0, 'Calculate P/B from a verified market capitalization and reported book equity. Preserve their separate dates and withhold results for non-positive equity.', 'Confirm a licensed market capitalization source.'],
    [50, 'Kete calculates return on equity from filed net income and average opening and closing parent shareholders’ equity. Compare live issuer figures after SEC activation.', 'Authorize the contact for SEC requests and confirm African issuer coverage.'],
    [50, 'The test feed calculates trailing paid cash yield from verified same-currency amounts and a dated quote. It identifies the inclusion of any special cash payments and withholds incomplete cases.', 'Confirm the licensed dividend history and quote feed for customer display.'],
    [50, 'The SEC workspace calculates same-filing debt-to-equity from reported current debt, non-current debt and positive equity. Compare the results against live filings.', 'Authorize the SEC contact and confirm the African financial statements source.']
  ],
  '1E': [
    [75, 'Kete supports Alpaca IEX and exchange-qualified MyStocks trading-day charts in Preview. Verify intraday coverage and market hours on each approved customer feed.', 'Confirm chart display and historical-data rights for customer use.'],
    [75, 'Alpaca IEX passed in Preview. Verify a trading week across holidays and closed sessions on each approved customer feed.'],
    [75, 'Alpaca IEX passed in Preview. Compare a month of customer chart observations with source prices.'],
    [75, 'Alpaca IEX passed in Preview. Verify the three-month period and date boundaries across supported markets.'],
    [75, 'Alpaca IEX passed in Preview. Reconcile one-year price adjustments on the approved customer feeds.'],
    [75, 'Alpaca IEX passed in Preview. Verify five-year history, sparse histories, and new listings on the approved feeds.'],
    [75, 'RSI passed in Preview and calculation tests. Verify warm-up periods and short histories for the approved customer feeds.'],
    [75, 'MACD, signal line, and histogram passed in Preview and calculation tests. Verify with each customer feed.'],
    [75, 'The moving average passed in Preview and calculation tests. Verify its initial lookback on approved customer feeds.'],
    [75, 'Bollinger Bands passed in Preview and calculation tests. Verify the overlay with approved customer feeds.']
  ],
  '1F': [
    [50, 'Verify paper buy, fill, and reconciliation. Complete provider certification and a controlled live buy after approval.', 'Provide the broker’s live approval and allow-listed account access once available.'],
    [50, 'Verify paper sell, insufficient holdings, fees, and settlement. Complete the approved live sell check.'],
    [0, 'Verify customer consent, cancellation, funding, and retries with a provider supporting recurring orders.', 'Confirm the licensed broker’s recurring investment and direct funding capabilities.'],
    [50, 'Verify the paper market order lifecycle, including quote expiry and closed markets. Run the authorized provider acceptance check.'],
    [50, 'Verify paper limit orders, pending status and fills. Run the live provider acceptance check.'],
    [50, 'Verify paper stop triggers and execution. Verify the live provider handles gaps and cancellation correctly.'],
    [50, 'Verify paper take-profit orders and paired exit cancellation. Run the live provider acceptance check.']
  ],
  '1G': [
    [50, 'Verify an approved catalogue listing can be saved, reopened on a fresh session, and removed.'],
    [75, 'The page and database isolation passed. Verify a test customer can create and rename a list, move an asset, and delete a list without losing the asset.'],
    [50, 'Save a research note and review date, then re-open them and verify opportunity tracking with approved market data.']
  ],
  '1H': [
    [0, 'Add opted-in price targets, approved quote evaluation, duplicate suppression, and delivery verification.'],
    [0, 'Connect a dividend calendar and verify ex-date, payment date, and changes for eligible holdings.'],
    [0, 'Connect an approved earnings calendar and test time zones, rescheduled releases, and opt-outs.'],
    [0, 'Schedule alerts from verified maturity dates and exercise changes, holidays, and final redemption.'],
    [0, 'License a news feed and test symbol matching, source attribution, duplicates, and alert preferences.']
  ],
  '1I': [
    [0, 'Add authenticator enrollment, recovery, and step-up checks for sensitive operations.'],
    [0, 'Add trusted-device review, challenge, and revocation. Test lost-device recovery.'],
    [25, 'Map encryption and key custody across client, server, and provider boundaries. Implement and verify end-to-end protection where required.'],
    [0, 'Integrate fraud monitoring and case review. Test identity abuse, unusual activity, and escalation.'],
    [50, 'Verify refresh, expiry, sign-out, and protected screens across devices. Add session review and device-level revocation.'],
    [25, 'Record security-sensitive account and order events with privacy-safe, tamper-resistant retention and admin audit access.']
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
    [0, 'Add secure PDF downloads and verify supported statements, pagination, and access checks.']
  ],
  '1L': [
    [0, 'Connect staffed chat with routing, hours, and conversation history. Verify escalation to an agent.'],
    [0, 'Configure the customer support mailbox and verify ticket intake, response, and delivery.'],
    [0, 'Provision staffed phone support and verify call routing and fallback during closed hours.'],
    [0, 'Connect a sourced support assistant and verify safe handoff when it lacks a reliable answer.']
  ],
  '2': [
    [0, 'Connect licensed news, fundamentals, and historical data. Verify citations, uncertainty, and unsupported explanations.'],
    [100, 'Preview verified ₦150 annually on ₦100,000 at 0.15%, plus edited amounts, currency changes, and zero fees.'],
    [25, 'Build an explainable score from holdings and risk preferences. Validate concentration, missing data, and currency cases.'],
    [50, 'Verify all five goal types in Preview and exercise saved amounts, monthly estimates, edits, and deletion on a test account.']
  ],
  '3': [
    [25, 'Connect verified holdings and goals to an approved suitability workflow. Review recommendations, disclosures, and jurisdiction limits.'],
    [0, 'Use verified declines to trigger neutral prompts. Test that users can still complete the sell flow without pressure.'],
    [25, 'Add rules for concentration and risk mismatches, and verify suggestions against representative portfolios.'],
    [100, 'Preview verified all seven sourced explainers, including corporate bonds, debentures, mutual funds, and Treasury bills.'],
    [50, 'Verify the inflation calculator, then connect an official dated CPI series to show an observed purchasing-power change.'],
    [25, 'Build explainable model allocations by risk band and test suitability checks and approved execution handoff.'],
    [0, 'Build opt-in identity verification, selective profile disclosure, moderation, and verified performance sharing.']
  ],
  '4': [
    [0, 'Obtain compliance sign-off for the advice scope. Verify grounded outputs, disclosures, human review, and suitability restrictions.'],
    [50, 'Verify a test account can create, edit, reload, and track private goals across all supported categories.'],
    [25, 'Verify risk diagnostics and repair suggestions with approved prices, holdings, and the investor’s stated risk profile.'],
    [0, 'Build coaching around stated goals and verified market events. Test user controls and neutral wording.'],
    [100, 'Preview verified expandable explanations with an example, key terms to check, and source links for each investment type.'],
    [25, 'Connect the questionnaire to live portfolio risk measures and verify limits, alert behavior, and user controls.'],
    [0, 'Implement jurisdiction-specific rules with professional review and test tax lots, eligibility, portability, and disclosures.'],
    [100, 'Verified in Preview with monthly contributions, an editable horizon, and a year-by-year breakdown.']
  ]
};
