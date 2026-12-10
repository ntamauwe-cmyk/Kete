# Kete

Kete is an African-first market discovery and investment portfolio workspace for stocks, ETFs, bonds and funds, designed from scratch. It is separate from the existing Infinite Rem project.

## Run locally

Use Node.js 22.12 or newer:

```sh
npm ci
npm run dev
```

Vite prints a local URL. Create the production assets with `npm run build`; `npm run preview` serves the built output locally.

## Current investor features

- Responsive Kete identity and navigation.
- Supabase account registration, sign-in, sign-out, password recovery, profile and user-scoped database access.
- Provider market-data proxy for normalized stocks, ETFs, bonds and fund listings, quote batches and movers.
- Market directory and comparison workspace designed for provider-sourced prices, timestamps, currency and tradability.
- Account-backed watchlists.
- Portfolio ledger for user-recorded completed trades, weighted-average cost basis and realized gains/losses.
- Provider-first product boundary: Kete records research and portfolio activity; the licensed provider handles KYC, funding, custody and order execution.
- Premium responsive interface using Kete's navy, amber and warm-cream palette.
- `ARCHITECTURE.md`, `BUSINESS_MODEL.md`, and `BRAND_AND_EDGE.md` document product boundaries, business model, and integration plan.

## Provider access and production status

The MyStocks Africa partner workspace currently shows Sandbox access available with 15-minute delayed quotes; Hosted Live approval is under review. Kete's market API requires the sandbox key to be stored as the Vercel environment variable `MYSTOCKS_SANDBOX_API_KEY`, plus `MYSTOCKS_PUBLIC_DISPLAY_APPROVED=true` only after MyStocks confirms the applicable display and redistribution rights. Never put the key in browser code or commit it. No current market price is fabricated when the feed is unavailable.

The portfolio ledger records trades users have already completed with their investment provider; it does not submit buy or sell orders. Real account onboarding, KYC, funding, custody, execution, statements, quote valuations and unrealized gain/loss need production provider contracts, credentials, approved data rights and launch checks. See `PRODUCTION_CHECKLIST.md` for the current release status.

## Production build path

1. Confirm the legal/regulatory model and provider scope with Nigerian securities counsel and target providers.
2. Agree product catalog and fee data feeds, attribution, disclosures and provider-hosted onboarding contracts.
3. Build catalog ingestion, provenance and staleness controls, API, identity/consent, audit trail and provider operations console.
4. Add secure provider handoff, signed webhooks, idempotency, reconciliation and monitoring.
5. Perform privacy, security, accessibility and operational reviews before a public launch.

See `ARCHITECTURE.md` for system components and the handoff sequence.

## Static hosting

The repository includes Vercel configuration for a static Vite deployment. Import the GitHub repository with the project root set to this directory; build command is `npm run build` and output directory is `dist`. A GitHub Actions workflow runs `npm ci` and `npm run build` on pushes to `main` and pull requests. Hosting the prototype publicly does not make it a production investment service: provider integrations, accurate sourced data, privacy/legal documents, production operations and applicable regulatory permissions remain prerequisites before offering investment functionality.
