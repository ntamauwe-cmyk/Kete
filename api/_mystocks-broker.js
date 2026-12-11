// Shared MyStocks broker connection (Broker and Trading APIs, Partner API v1, OpenAPI 3.1 contract).
// Switching from Sandbox to Live is configuration only: a pk_live_ key and an explicit switch, in Production only.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { RequestError, identifierPattern, sandboxRoot } from './mystocks-sandbox.js';

export const liveRoot = 'https://mystocks.africa/api/v1/partner';

export function brokerEnvironment(env = process.env) {
  if (env.VERCEL_ENV === 'production') {
    if (env.MYSTOCKS_LIVE_ENABLED !== 'true') return { mode: 'off', reason: 'MyStocks Live has not been switched on for Kete.' };
    if (!env.MYSTOCKS_LIVE_API_KEY?.startsWith('pk_live_')) return { mode: 'off', reason: 'The MyStocks Live key is missing or is not a live key.' };
    return { mode: 'live', root: liveRoot, key: env.MYSTOCKS_LIVE_API_KEY };
  }
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'kete-brand-assets' &&
      env.MYSTOCKS_SANDBOX_API_KEY?.startsWith('sk_sandbox_')) {
    return { mode: 'sandbox', root: sandboxRoot, key: env.MYSTOCKS_SANDBOX_API_KEY };
  }
  return { mode: 'off', reason: 'MyStocks is not configured for this environment.' };
}

// One MyStocks sub-account per Kete investor; MyStocks enforces externalId uniqueness per partner.
export const externalIdFor = userId => 'kete-' + userId;
export const userIdFromExternalId = externalId => {
  const match = /^kete-([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.exec(externalId ?? '');
  return match ? match[1].toLowerCase() : null;
};

export async function openAccount(call, user) {
  const externalId = externalIdFor(user.id);
  const name = String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? '').trim().slice(0, 120);
  return call('/users', {
    method: 'POST', idempotencyKey: 'kete-open-' + user.id,
    body: { externalId, email: user.email, ...(name ? { displayName: name } : {}) }
  });
}

export const kycVerified = account => String(account?.kycStatus ?? '').toUpperCase() === 'VERIFIED';

const country = /^[A-Z]{2}$/;
const documentTypes = ['PASSPORT', 'NATIONAL_ID', 'DRIVERS_LICENSE', 'VOTERS_CARD', 'RESIDENCE_PERMIT', 'OTHER'];

// Builds the KYC assertion body from a completed identity-provider result. Throws instead of asserting anything
// the provider did not establish: Kete never marks an investor verified without a provider reference.
export function kycAssertion(result) {
  const status = String(result?.status ?? '').toUpperCase();
  const level = String(result?.level ?? '').toUpperCase();
  const provider = String(result?.provider ?? '').trim();
  const reference = String(result?.reference ?? '').trim();
  if (!['PENDING', 'VERIFIED', 'REJECTED'].includes(status)) throw new RequestError(400, 'The identity result has no usable status.');
  if (!/^[a-z0-9_.-]{2,40}$/i.test(provider) || !/^[\w.:-]{4,120}$/.test(reference)) {
    throw new RequestError(400, 'The identity result needs the provider name and its reference.');
  }
  const body = { status, provider, reference };
  if (status === 'REJECTED') {
    const reasonCode = String(result.reasonCode ?? '').toUpperCase();
    const reason = String(result.reason ?? '').trim();
    if (!/^[A-Z0-9_]{3,64}$/.test(reasonCode) || !reason || reason.length > 500) {
      throw new RequestError(400, 'A rejected identity result needs a reason code and customer-safe guidance.');
    }
    return { ...body, level: 'NONE', reasonCode, reason };
  }
  if (status === 'VERIFIED' && !['BASIC', 'FULL'].includes(level)) throw new RequestError(400, 'A verified identity result needs its level.');
  body.level = status === 'PENDING' ? 'NONE' : level;
  if (documentTypes.includes(result.idDocumentType)) body.idDocumentType = result.idDocumentType;
  if (/^\d{4}-\d{2}-\d{2}$/.test(result.dateOfBirth ?? '')) body.dateOfBirth = result.dateOfBirth;
  for (const field of ['nationality', 'countryOfResidence', 'taxResidency']) {
    if (country.test(result[field] ?? '')) body[field] = result[field];
  }
  return body;
}

export function assertKyc(call, accountId, result) {
  if (!identifierPattern.test(accountId ?? '')) throw new RequestError(400, 'Choose a MyStocks account.');
  const body = kycAssertion(result);
  const key = 'kete-kyc-' + createHash('sha256').update([accountId, body.provider, body.reference, body.status].join(':')).digest('hex').slice(0, 48);
  return call('/users/' + accountId + '/kyc', { method: 'POST', idempotencyKey: key, body });
}

export async function readOrder(call, base, orderId) {
  if (!identifierPattern.test(orderId ?? '')) throw new RequestError(400, 'Choose an order.');
  return call(base + '/orders/' + orderId);
}

export async function cancelOrder(call, base, orderId) {
  const order = await readOrder(call, base, orderId);
  if (order.cancelable === false) throw new RequestError(409, 'This order can no longer be cancelled.', 'NOT_CANCELLABLE');
  return call(base + '/orders/' + orderId, { method: 'DELETE', idempotencyKey: 'kete-cancel-' + orderId });
}

// Webhooks: MyStocks signs the raw body with HMAC-SHA256 and sends x-mystocks-signature: sha256=<hex>.
export function verifySignature(raw, header, secret) {
  if (typeof header !== 'string' || !/^sha256=[a-f0-9]{64}$/.test(header) || typeof secret !== 'string' || secret.length < 16) return false;
  const expected = Buffer.from('sha256=' + createHmac('sha256', secret).update(raw).digest('hex'));
  return timingSafeEqual(expected, Buffer.from(header));
}

export const webhookEvents = Object.freeze(['trade.settled', 'trade.rejected', 'deposit.confirmed', 'withdraw.confirmed',
  'wallet.credited', 'kyc.updated', 'dividend.paid', 'account.frozen', 'incident.declared', 'incident.resolved']);

export function parseEvent(raw) {
  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch { return null; }
  if (!payload || typeof payload !== 'object' || typeof payload.event !== 'string' || !/^[a-z]+\.[a-z_]+$/.test(payload.event)) return null;
  const occurredAt = Date.parse(payload.timestamp);
  if (!Number.isFinite(occurredAt)) return null;
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const text = value => typeof value === 'string' && identifierPattern.test(value) ? value : null;
  return {
    digest: createHash('sha256').update(raw).digest('hex'),
    event: payload.event, known: webhookEvents.includes(payload.event),
    occurredAt: new Date(occurredAt).toISOString(),
    subAccountId: text(data.subAccountId), externalId: typeof data.externalId === 'string' ? data.externalId.slice(0, 120) : null,
    userId: userIdFromExternalId(data.externalId), orderId: text(data.orderId), payload
  };
}
