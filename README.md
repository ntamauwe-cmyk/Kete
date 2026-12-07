# Kete

Kete is a new ETF discovery, comparison and portfolio workspace, designed from scratch. It is separate from the existing Infinite Rem project.

## Run locally

Use Node.js 22.12 or newer:

```sh
npm ci
npm run dev
```

Vite prints a local URL. Create the production assets with `npm run build`; `npm run preview` serves the built output locally.

## Current prototype features

- Responsive Kete identity and navigation.
- Sample ETF catalog with search and filters.
- Fee, exposure, holdings and provider comparison.
- Watchlist and compare selections saved in this browser.
- Manual sample portfolio entries and allocation view.
- Education cards and cost/risk checklists.
- Provider handoff preview with clear disclosure that no order is placed and Kete does not hold investment principal.
- Provider workspace preview with local provider profile and ETF catalog drafts, eligibility fields, integration guide, and simulated referral status log.
- `ARCHITECTURE.md`, `BUSINESS_MODEL.md`, and `BRAND_AND_EDGE.md` document product boundaries, business model, and integration plan.

## Prototype limitations

All ETF data and provider listings are illustrative and not live market data. Provider links are simulated. The provider workspace drafts and referral events are saved only in browser storage and are not transmitted to Kete or a provider. There is no account system, backend, live price feed, payment, KYC, brokerage connection, order placement, suitability assessment, tax calculation, or personalized investment advice. Do not treat sample prices, fees or holdings as current.

## Production build path

1. Confirm the legal/regulatory model and provider scope with Nigerian securities counsel and target providers.
2. Agree product catalog and fee data feeds, attribution, disclosures and provider-hosted onboarding contracts.
3. Build catalog ingestion, provenance and staleness controls, API, identity/consent, audit trail and provider operations console.
4. Add secure provider handoff, signed webhooks, idempotency, reconciliation and monitoring.
5. Perform privacy, security, accessibility and operational reviews before a public launch.

See `ARCHITECTURE.md` for system components and the handoff sequence.

## Static hosting

The repository includes Vercel configuration for a static Vite deployment. Import the GitHub repository with the project root set to this directory; build command is `npm run build` and output directory is `dist`. A GitHub Actions workflow runs `npm ci` and `npm run build` on pushes to `main` and pull requests. Hosting the prototype publicly does not make it a production investment service: provider integrations, accurate sourced data, privacy/legal documents, production operations and applicable regulatory permissions remain prerequisites before offering investment functionality.
