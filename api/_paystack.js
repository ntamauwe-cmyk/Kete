// Paystack connector for Kete Plus (Paystack Subscriptions: a plan created in the Paystack dashboard,
// checkout via transaction/initialize with the plan code, and signed webhooks). Test keys on the Preview
// branch; live keys only in Production with KETE_PLUS_ENABLED=true. Kete never sees card details.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const root = 'https://api.paystack.co';
const planPattern = /^PLN_[A-Za-z0-9]{4,40}$/;

export function billingEnvironment(env = process.env) {
  const key = env.PAYSTACK_SECRET_KEY ?? '';
  const plan = env.PAYSTACK_PLAN_CODE ?? '';
  if (!planPattern.test(plan)) return { mode: 'off', reason: 'No Kete Plus plan is configured.' };
  if (env.VERCEL_ENV === 'production') {
    if (env.KETE_PLUS_ENABLED !== 'true') return { mode: 'off', reason: 'Kete Plus has not been switched on.' };
    if (!key.startsWith('sk_live_')) return { mode: 'off', reason: 'The Paystack live key is missing.' };
    return { mode: 'live', key, plan };
  }
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'kete-brand-assets' && key.startsWith('sk_test_')) {
    return { mode: 'test', key, plan };
  }
  return { mode: 'off', reason: 'Paystack is not configured for this environment.' };
}

export function paystackClient(key, fetchImpl = fetch) {
  return async (path, { method = 'GET', body } = {}) => {
    let response;
    try {
      response = await fetchImpl(root + path, {
        method, headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined, redirect: 'error', signal: AbortSignal.timeout(8000)
      });
    } catch { throw Object.assign(new Error('Paystack did not respond. Try again shortly.'), { status: 502, paystack: true }); }
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.status !== true) {
      throw Object.assign(new Error('Paystack could not complete this request.'), { status: response.status >= 500 ? 502 : 400, paystack: true });
    }
    return result.data;
  };
}

// Paystack-Signature: t=<unix>,v1=<kid>:<hex HMAC-SHA512 of "t." + raw body> with the webhook signing secret,
// within 5 minutes. Older integrations get x-paystack-signature: hex HMAC-SHA512 of the raw body with the secret key.
export function verifyPaystack(raw, headers, { signingSecret, secretKey }, now = Math.floor(Date.now() / 1000)) {
  const modern = headers['paystack-signature'];
  if (typeof modern === 'string' && signingSecret) {
    let t = null;
    const signatures = [];
    for (const part of modern.split(',')) {
      const [name, ...rest] = part.split('=');
      const value = rest.join('=').trim();
      if (name.trim() === 't' && /^\d+$/.test(value)) t = Number(value);
      if (name.trim() === 'v1' && value.includes(':')) signatures.push(value.slice(value.indexOf(':') + 1));
    }
    if (t === null || Math.abs(now - t) > 300) return false;
    const expected = createHmac('sha512', signingSecret).update(t + '.').update(raw).digest();
    return signatures.some(hex => /^[0-9a-f]{128}$/.test(hex) && timingSafeEqual(expected, Buffer.from(hex, 'hex')));
  }
  const legacy = headers['x-paystack-signature'];
  if (typeof legacy !== 'string' || !/^[0-9a-f]{128}$/.test(legacy) || !secretKey) return false;
  return timingSafeEqual(createHmac('sha512', secretKey).update(raw).digest(), Buffer.from(legacy, 'hex'));
}

export const digestOf = raw => createHash('sha256').update(raw).digest('hex');

const codes = { customer: /^CUS_[A-Za-z0-9]{4,40}$/, subscription: /^SUB_[A-Za-z0-9]{4,40}$/ };
const when = value => Number.isFinite(Date.parse(value)) ? new Date(Date.parse(value)).toISOString() : null;

// Turns one verified Paystack event into the subscription change it implies, or null when it changes nothing.
export function subscriptionChange(payload, planCode) {
  const data = payload?.data ?? {};
  const customer = codes.customer.test(data.customer?.customer_code ?? '') ? data.customer.customer_code : null;
  const plan = data.plan?.plan_code ?? data.subscription?.plan?.plan_code ?? null;
  const subscription = [data.subscription_code, data.subscription?.subscription_code].find(code => codes.subscription.test(code ?? '')) ?? null;
  if (!customer || plan !== planCode) return null;
  const change = { customer_code: customer, ...(subscription ? { subscription_code: subscription } : {}) };
  switch (payload.event) {
    case 'subscription.create':
      return { ...change, status: 'active', current_period_end: when(data.next_payment_date) };
    case 'charge.success':
      return data.status === 'success' ? { ...change, status: 'active' } : null;
    case 'invoice.payment_failed':
      return { ...change, status: 'attention' };
    case 'subscription.not_renew':
      return { ...change, status: 'non-renewing' };
    case 'subscription.disable':
      return { ...change, status: data.status === 'complete' ? 'completed' : 'cancelled' };
    default:
      return null;
  }
}

// Kete Plus applies while a subscription is active, or until the end of a paid period that will not renew.
export function hasPlus(row, now = Date.now()) {
  if (!row) return false;
  if (row.status === 'active' || row.status === 'attention') return true;
  return row.status === 'non-renewing' && Date.parse(row.current_period_end) > now;
}
