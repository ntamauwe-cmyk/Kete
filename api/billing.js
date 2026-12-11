// Kete Plus billing: plan details from Paystack, checkout, return verification and self-service management.
import { RequestError, requireSignedIn } from './mystocks-sandbox.js';
import { billingEnvironment, hasPlus, paystackClient } from './_paystack.js';
import { serviceDb } from './_service-db.js';

const reply = (res, status, value) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(value));
};

const origin = env => env.VERCEL_ENV === 'production' ? 'https://www.ketecapital.com'
  : 'https://kete-git-kete-brand-assets-rae-horison-technologies.vercel.app';

export default async function handler(req, res, env = process.env, fetchImpl = fetch) {
  const billing = billingEnvironment(env);
  const db = serviceDb(env, fetchImpl);
  if (billing.mode === 'off' || !db) return reply(res, 503, { error: 'Kete Plus is not available yet.', mode: 'off' });
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST.' });
  try {
    const { user } = await requireSignedIn(req);
    const action = req.body?.action;
    const paystack = paystackClient(billing.key, fetchImpl);
    const [row] = await db.select('kete_subscriptions', 'user_id=eq.' + user.id + '&select=*');
    if (action === 'status') {
      const plan = await paystack('/plan/' + billing.plan);
      return reply(res, 200, {
        mode: billing.mode, plus: hasPlus(row), status: row?.status ?? null, periodEnd: row?.current_period_end ?? null,
        plan: { name: plan.name, amount: Number(plan.amount) / 100, currency: plan.currency, interval: plan.interval }
      });
    }
    if (action === 'subscribe') {
      if (hasPlus(row)) throw new RequestError(409, 'Kete Plus is already active on your account.');
      const customer = await paystack('/customer', { method: 'POST', body: { email: user.email, metadata: { kete_user_id: user.id } } });
      await db.insert('kete_subscriptions', {
        user_id: user.id, provider: 'paystack', environment: billing.mode, plan_code: billing.plan,
        status: 'pending', customer_code: customer.customer_code,
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });
      const checkout = await paystack('/transaction/initialize', { method: 'POST', body: {
        email: user.email, amount: '100', plan: billing.plan, callback_url: origin(env) + '/?return=plus',
        metadata: { kete_user_id: user.id }
      } });
      return reply(res, 200, { url: checkout.authorization_url, reference: checkout.reference });
    }
    if (action === 'verify') {
      const reference = String(req.body?.reference ?? '');
      if (!/^[A-Za-z0-9_.=-]{6,100}$/.test(reference)) throw new RequestError(400, 'Choose a payment reference.');
      const payment = await paystack('/transaction/verify/' + encodeURIComponent(reference));
      const planCode = payment.plan_object?.plan_code ?? payment.plan;
      // Only a fresh payment completes a checkout this investor just started; an old reference cannot
      // re-activate a cancelled subscription. Later state changes come only from signed webhooks.
      const fresh = Date.now() - Date.parse(payment.paid_at) < 3600000;
      if (payment.status !== 'success' || planCode !== billing.plan || payment.metadata?.kete_user_id !== user.id || !fresh || row?.status !== 'pending') {
        return reply(res, 200, { plus: hasPlus(row), status: row?.status ?? null, confirmed: false });
      }
      const [saved] = await db.update('kete_subscriptions', 'user_id=eq.' + user.id, { status: 'active', updated_at: new Date().toISOString() });
      return reply(res, 200, { plus: hasPlus(saved), status: saved?.status ?? null, confirmed: true });
    }
    if (action === 'manage') {
      if (!row?.subscription_code) throw new RequestError(409, 'Paystack has not confirmed a subscription to manage yet.');
      const link = await paystack('/subscription/' + row.subscription_code + '/manage/link');
      return reply(res, 200, { url: link.link });
    }
    throw new RequestError(400, 'Unknown billing action.');
  } catch (error) {
    const known = error instanceof RequestError || error.paystack === true;
    return reply(res, known ? error.status : 502, { error: known ? error.message : 'Billing is temporarily unavailable.' });
  }
}
