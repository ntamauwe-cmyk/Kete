# Practice trading and Kete Plus

**Practice** lets investors learn with $10,000 of practice money. Kete runs its own simulator: no order goes to a broker and no money moves.
- Each fill uses MyStocks' latest delayed price, read on the server. The price's observation time and market status are stored with the trade, and the browser cannot set the price.
- Fees are 0.75% per trade, the same as MyStocks' broker fee.
- Prices older than 10 days, unpriced stocks and suspended stocks are refused.
- Free accounts get 20 trades a month and one reset every 30 days.

**Kete Plus** removes the trade limit and allows a daily reset. Billing runs on Paystack Subscriptions:
- The plan is created in the Paystack dashboard.
- Checkout is Paystack's hosted page.
- Signed webhooks keep the subscription status current.
- "Manage subscription" opens Paystack's own page.
Kete never sees card details.

| Environment | Practice | Kete Plus |
|---|---|---|
| Preview (`kete-brand-assets`) | Sandbox prices, once the database change is applied and `SUPABASE_SERVICE_ROLE_KEY` is set | Paystack **test** keys (`sk_test_`) |
| Production | Off until `PRACTICE_ENABLED=true`, `MYSTOCKS_PUBLIC_DISPLAY_APPROVED=true` and a `pk_live_` key | Off until `KETE_PLUS_ENABLED=true` and an `sk_live_` key |

## Owner steps
1. Approve the database change `supabase/migrations/20261211150000_practice_and_billing.sql`. To undo it, use `supabase/rollbacks/…down.sql`.
2. Create a Paystack account (business: Kete).
3. In **test mode**:
   - Create a plan, "Kete Plus", monthly, in NGN at your chosen price. Copy its `PLN_…` code.
   - Under Settings → API Keys & Webhooks, set the webhook URL to `https://kete-git-kete-brand-assets-rae-horison-technologies.vercel.app/api/paystack-webhook`.
4. In Vercel → Settings → Environment Variables, for **Preview only**, add these. Never paste them in chat.
   - `PAYSTACK_SECRET_KEY`: the test secret key, marked Sensitive.
   - `PAYSTACK_PLAN_CODE`: the plan code.
   - `PAYSTACK_WEBHOOK_SECRET`: the webhook signing secret, if Paystack shows one.
5. For going live later:
   - Paystack live keys and a live plan, with the webhook pointed at `https://www.ketecapital.com/api/paystack-webhook`.
   - The Production variables, then `KETE_PLUS_ENABLED=true`.
   - Paystack business verification.
   - Check whether VAT applies, and add the subscription terms to the Terms page.

## Not included, on purpose
- **Automatic trades or signals.** They could count as investment advice, so the investor makes every practice decision.
- **Using MyStocks' sandbox as the customer product.** MyStocks says it is for partner integration testing.
