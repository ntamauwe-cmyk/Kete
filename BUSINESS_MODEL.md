# FundBridge: a viable business model

## Recommended position

Build a provider-neutral ETF discovery, comparison and portfolio workspace. Banks, brokers and fund providers remain the regulated product providers: they onboard and verify customers, hold assets, execute trades, process payments and provide statements. FundBridge earns primarily from providers for qualified acquisition and software services; any buyer-paid subscription or convenience charge is separate, optional and shown before purchase.

This creates a lower-capital path than becoming a broker or custodian. It also keeps the buyer's investment money away from FundBridge. It does not automatically exempt FundBridge from financial regulation: personalized product recommendations, order routing, transaction-based compensation and solicitation may constitute regulated activity. Obtain Nigerian securities counsel's written scope assessment before launch; if the model is regulated, partner with a registered operator or pursue the required SEC registration.

## Revenue streams already used in financial software

1. **Provider SaaS subscription:** monthly/annual fee for a catalog manager, embeddable ETF marketplace, analytics, onboarding funnel, campaign tracking and support dashboard. Predictable recurring revenue and useful even when the provider's customer does not trade.
2. **Qualified referral or funded-account bounty:** provider pays a fixed disclosed amount for an eligible, verified, funded account, subject to contract, local law and fair-promotion requirements. Prefer this over a percentage of trade volume to reduce incentives to encourage excessive trading.
3. **Integration and implementation:** one-time setup fee for API work, branding, compliance review, data feeds and launch support. Price by scope; do not subsidize custom builds indefinitely.
4. **Enterprise analytics:** aggregate, privacy-preserving conversion and engagement insights for providers. Never sell identifiable financial or behavioral data; obtain consent and meet Nigeria Data Protection Act obligations.
5. **Optional consumer premium:** subscription for advanced portfolio tracking, alerts, tax-document organization, watchlists, goal projections, exports and household views. Keep core ETF comparison and fee disclosure free. Avoid charging a mandatory fee per click or order until validated; it adds friction and can trigger intermediary rules.
6. **Education and employer/bank distribution:** paid financial-wellness programs, white-label access or sponsored courses, with clear labeling and no pay-to-rank fund placements.

## Best initial mix

- **Base:** 3–5 provider SaaS pilots with setup fees and modest monthly minimums.
- **Growth:** disclosed fixed bounties for completed, eligible referrals.
- **Optional upside:** consumer Plus tier and bank/wealth-platform white-label licensing after product-market fit.
- **Avoid at first:** custody, pooling, internal wallet, proprietary trading, undisclosed commissions, paid ranking, personalized recommendations and transaction-volume incentives.

## Provider-friendly integration package

- Start with referral links and provider-hosted onboarding/checkout. No FundBridge custody, no payment collection for investment principal.
- Offer a standard API and webhook specification for catalog, eligibility, quote/fee estimate, application status, funding confirmation, order status and reconciliation.
- Provide secure OAuth/OIDC handoff, signed state, short-lived tokens, idempotent webhooks, event logs, sandbox, API keys with rotation, rate limits, versioning and uptime/support commitments.
- Allow a no-API launch using CSV/SFTP catalog updates and referral attribution; upgrade to API later.
- Provider retains customer KYC/AML, appropriateness/suitability, disclosures, sanctions checks, money movement, custody, execution, confirmations and complaints about product execution.
- Contractually define referral attribution, eligible jurisdictions, customer consent, data roles/retention, service levels, incident notification, reversals/fraud, fee schedule and termination/export.
- Make listings free or low-cost with paid placement prohibited or clearly labeled. Rank by user-selected criteria and objective attributes (fees, exposure, domicile, liquidity, provider availability), not the highest payer.

## Unit economics to prove before scaling

Track per provider and channel:

- Provider acquisition cost and sales cycle
- Integration cost / time-to-launch
- Monthly recurring revenue and gross margin per provider
- Visitor-to-provider-account and account-to-funded conversion
- Provider payout per funded account, payout delay and reversal rate
- Consumer acquisition cost, retention, paid conversion and support cost
- Contribution margin after data licensing, payment fees, compliance and customer support

Do not scale paid consumer marketing until customer acquisition cost is recovered within 12 months from gross profit (target) and at least three providers renew after pilot. Keep monthly burn low with a small catalog and provider-hosted checkout. Treat market-data licensing, legal review, security testing and support as real costs, not optional polish.

## Illustrative break-even scenario (assumptions, not market quotes)

Assume monthly operating cost of ₦8m; 10 providers paying ₦400k/month each; 1,000 successful qualified referrals at ₦2,000 each/month; and 500 consumer Plus subscribers at ₦2,000/month. Gross monthly revenue would be ₦8m, before taxes, payment costs, sales commissions, data, compliance, support and churn. This is a stress-test worksheet, not a forecast: validate willingness to pay and referral economics in signed pilots before using these figures.

## Nigeria compliance and operating notes

- SEC Nigeria identifies digital sub-broker, investment adviser and robo-adviser categories. Its published digital sub-broker checklist includes application/processing/registration fees, sponsored individuals and annual renewal. A January 2026 SEC circular states revised minimum capital for Digital Sub-Broker of ₦10m (effective/current details and transition dates must be confirmed directly with SEC before relying on this figure).
- SEC rules for digital intermediaries include record-keeping and governance obligations. The SEC also states that only registered entities are authorized to promote investment services, advise or solicit funds in Nigeria's capital market. Referral and marketplace positioning therefore needs a formal legal review; labels alone do not determine regulatory status.
- Stay away from receiving or controlling investment principal. Any separate buyer service fee should be collected as ordinary software/service revenue, clearly itemized and not bundled into the investment transfer.
- Ask counsel to assess whether provider-paid bounties or per-transaction fees create sub-broker status or conflicts; disclose all compensation and provide neutral rankings.
- Follow the Nigeria Data Protection Act: data minimization, lawful basis/consent, privacy notice, processor/controller contracts, retention/deletion, security controls, data-subject request handling and breach process.
- Include provider identity, regulatory status, custody/execution party, complete fees, FX and transfer costs, ETF expense ratio, risk/price delay, tax caveats, complaint routes and conflict disclosure before redirecting.
- No guaranteed-return language. Do not label any provider as SEC-approved unless that specific claim and scope are verified.

## Sources to recheck before launch

- SEC Nigeria, [SEC Rules for FinTechs](https://www.sec.gov.ng/our-mandate/regulation/rules-and-regulations/sec-rules-for-fintechs/)
- SEC Nigeria, [Digital Sub-Broker registration requirements](https://home.sec.gov.ng/about/resources/checklists/individual-registration-requirements-for-each-cmo/sub-broker-digital-registration-requirements/)
- SEC Nigeria, [Revised minimum capital requirements circular (2026)](https://sec.gov.ng/documents/1427/CIRCULAR_Number_26-1._Minimum_Capital_Requirements.pdf)
- SEC Nigeria, [Find a registered operator](https://www.sec.gov.ng/for-investors/find-a-registered-operator/)
- Bamboo Help Centre, [US stocks fees](https://faq.investbamboo.com/en/articles/3429617-fees-charges-us-stocks)
- Trove, [Nigeria product page](https://www.trovefinance.com/nigeria/) and [FAQ](https://www.trovefinance.com/faq/)

*This is a product strategy document, not legal, tax or investment advice. Regulatory requirements and fees change; get local counsel and confirm directly with the SEC and each provider before launch.*
