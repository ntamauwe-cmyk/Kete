// Receives Paystack events, verifies the signature over the exact bytes sent, records each delivery once and
// updates the Kete Plus subscription it refers to. Off until Paystack and the service-role key are configured.
import { billingEnvironment, digestOf, subscriptionChange, verifyPaystack } from './_paystack.js';
import { serviceDb } from './_service-db.js';

export const config = { api: { bodyParser: false } };
const maxBytes = 64 * 1024;

async function readRaw(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) return null;
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

const reply = (res, status, value) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(value));
};

export default async function handler(req, res, env = process.env, fetchImpl = fetch) {
  const billing = billingEnvironment(env);
  const db = serviceDb(env, fetchImpl);
  if (billing.mode === 'off' || !db) return reply(res, 503, { error: 'Billing updates are not enabled for this environment.' });
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST.' });
  const raw = await readRaw(req);
  if (!raw) return reply(res, 413, { error: 'Update too large.' });
  if (!verifyPaystack(raw, req.headers, { signingSecret: env.PAYSTACK_WEBHOOK_SECRET, secretKey: billing.key })) {
    return reply(res, 401, { error: 'Invalid signature.' });
  }
  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch { return reply(res, 400, { error: 'Unreadable update.' }); }
  if (!payload || typeof payload.event !== 'string') return reply(res, 400, { error: 'Unreadable update.' });
  try {
    // Recorded once; the subscription change is applied again on a retry, which is safe because it sets a state.
    await db.insert('kete_billing_events', {
      digest: digestOf(raw), environment: billing.mode, event: payload.event.slice(0, 60), payload
    }, { ignoreDuplicates: true, onConflict: 'digest' });
    const change = subscriptionChange(payload, billing.plan);
    if (change) {
      const { customer_code: customer, ...patch } = change;
      const updated = await db.update('kete_subscriptions', 'customer_code=eq.' + customer + '&provider=eq.paystack',
        { ...patch, updated_at: new Date().toISOString() });
      if (updated?.[0]?.user_id) await db.update('kete_billing_events', 'digest=eq.' + digestOf(raw), { user_id: updated[0].user_id });
    }
    return reply(res, 200, { received: true });
  } catch {
    return reply(res, 503, { error: 'The update could not be recorded. Retry later.' });
  }
}
