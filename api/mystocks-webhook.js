// Receives MyStocks webhooks, verifies the HMAC signature over the exact bytes sent and records each delivery once.
// Off until MYSTOCKS_WEBHOOK_SECRET (the secret registered with MyStocks) and SUPABASE_SERVICE_ROLE_KEY are set.
import { brokerEnvironment, parseEvent, verifySignature } from './_mystocks-broker.js';

export const config = { api: { bodyParser: false } };

const supabaseUrl = 'https://hfopxognxnydxkbhiiuz.supabase.co';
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
  const broker = brokerEnvironment(env);
  const secret = env.MYSTOCKS_WEBHOOK_SECRET;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (broker.mode === 'off' || !secret || secret.length < 16 || !serviceKey) {
    return reply(res, 503, { error: 'MyStocks updates are not enabled for this environment.' });
  }
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST.' });
  const raw = await readRaw(req);
  if (!raw) return reply(res, 413, { error: 'Update too large.' });
  if (!verifySignature(raw, req.headers['x-mystocks-signature'], secret)) return reply(res, 401, { error: 'Invalid signature.' });
  const event = parseEvent(raw);
  if (!event) return reply(res, 400, { error: 'Unreadable update.' });
  const response = await fetchImpl(supabaseUrl + '/rest/v1/kete_broker_events?on_conflict=digest', {
    method: 'POST',
    headers: {
      apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, 'Content-Type': 'application/json',
      Prefer: 'resolution=ignore-duplicates,return=minimal'
    },
    body: JSON.stringify({
      digest: event.digest, environment: broker.mode, event: event.event, occurred_at: event.occurredAt,
      sub_account_id: event.subAccountId, external_id: event.externalId, user_id: event.userId,
      order_id: event.orderId, payload: event.payload
    }),
    signal: AbortSignal.timeout(5000)
  }).catch(() => null);
  // A failed write returns 503 so MyStocks retries; a duplicate delivery is ignored and still acknowledged.
  if (!response?.ok) return reply(res, 503, { error: 'The update could not be recorded. Retry later.' });
  return reply(res, 200, { received: true });
}
