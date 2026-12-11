// Investor broker endpoint: each Kete investor's own MyStocks sub-account. Sandbox on the Preview branch;
// Live only in Production once MyStocks approves Kete and the owner sets the live key and switch.
import {
  RequestError, accountPath, catalog, findAccount, findRecentOrder, orderView, placeOrder, providerClient, quoteOrder,
  readConfirmation, referencePattern, requireSignedIn, requireVerifiedDevice, snapshot, symbolPattern
} from './mystocks-sandbox.js';
import { assertKyc, brokerEnvironment, cancelOrder, externalIdFor, kycVerified, openAccount, readOrder } from './_mystocks-broker.js';
import { dojahEnvironment, hostedLink, identityDecision, issueReference, readVerification, referenceBelongs } from './_dojah.js';
import { serviceHealth } from './_broker-health.js';
import { brokerList, brokers } from './_brokers.js';

const actions = ['status', 'catalog', 'open', 'credit', 'quote', 'submit', 'order', 'cancel', 'identity', 'verify-identity'];
const writes = ['open', 'credit', 'submit', 'cancel', 'identity', 'verify-identity'];
// Cancelling stays available during an incident so investors can still try to withdraw a waiting order.
const pausable = ['open', 'credit', 'quote', 'submit'];
const sandboxCredit = 1000;

function reply(res, status, value) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(value));
}

export default async function handler(req, res, env = process.env, fetchImpl = fetch) {
  const chosen = req.body?.broker ?? 'mystocks';
  if (!Object.hasOwn(brokers, chosen)) return reply(res, 400, { error: 'Choose a supported broker.' });
  if (chosen !== 'mystocks') {
    const { reason } = brokers[chosen].environment(env);
    return reply(res, 503, { error: brokers[chosen].name + ' investing is not available in Kete yet.', mode: 'off', reason });
  }
  const broker = brokerEnvironment(env);
  if (broker.mode === 'off') return reply(res, 503, { error: 'Investing through Kete is not open yet.', mode: 'off', reason: broker.reason });
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST for the broker connection.' });
  try {
    const { user } = await requireSignedIn(req);
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || !actions.includes(body.action)) {
      throw new RequestError(400, 'Unknown broker action.');
    }
    const { action } = body;
    if (action === 'credit' && broker.mode !== 'sandbox') throw new RequestError(400, 'Virtual funds are only available in the test environment.');
    if (writes.includes(action)) await requireVerifiedDevice(req, 'broker_' + action);
    const call = providerClient(broker.key, broker.root);
    if (action === 'catalog') return reply(res, 200, await catalog(call, { ...body, orderable: true }));
    const service = await serviceHealth(call, broker.root);
    if (pausable.includes(action) && service.paused) {
      throw new RequestError(503, service.message, 'PROVIDER_PAUSED');
    }
    const externalId = externalIdFor(user.id);
    let account = await findAccount(call, externalId);
    if (action === 'open' && !account) {
      await openAccount(call, user);
      account = await findAccount(call, externalId);
    }
    if (!account) {
      if (action === 'status') return reply(res, 200, { mode: broker.mode, service, brokers: brokerList(env), account: null });
      throw new RequestError(409, 'Open your investment account first.', 'NO_ACCOUNT');
    }
    const base = accountPath(account, externalId);
    const accountId = base.slice('/users/'.length);
    if (action === 'status' || action === 'open') {
      return reply(res, 200, { mode: broker.mode, service, brokers: brokerList(env), ...(await snapshot(call, base, account)) });
    }
    if (action === 'order') {
      if (typeof body.orderId === 'string') return reply(res, 200, { order: orderView(await readOrder(call, base, body.orderId)) });
      if (typeof body.symbol !== 'string' || !symbolPattern.test(body.symbol) ||
          typeof body.reference !== 'string' || !referencePattern.test(body.reference)) {
        throw new RequestError(400, 'Choose an order.');
      }
      const order = await findRecentOrder(call, base, body.symbol, body.reference);
      return reply(res, 200, { order: order ? orderView(order) : null });
    }
    if (String(account.status).toLowerCase() !== 'active') {
      throw new RequestError(409, 'Your investment account is not active. Contact Kete support.', 'ACCOUNT_INACTIVE');
    }
    if (action === 'cancel') return reply(res, 200, { order: orderView(await cancelOrder(call, base, body.orderId)) });
    if (action === 'identity' || action === 'verify-identity') {
      if (kycVerified(account)) return reply(res, 200, { state: 'verified', message: 'Identity verified.' });
      const dojah = dojahEnvironment(env);
      if (dojah.mode === 'off' || (dojah.mode === 'live') !== (broker.mode === 'live')) {
        throw new RequestError(503, 'Identity checks are not available yet.', 'IDENTITY_OFF');
      }
      if (action === 'identity') {
        const reference = issueReference(user.id, dojah.secret);
        return reply(res, 200, { mode: dojah.mode, reference, url: hostedLink(dojah, reference) });
      }
      if (!referenceBelongs(body.reference, user.id, dojah.secret)) throw new RequestError(400, 'Start a new identity check.', 'BAD_REFERENCE');
      const decision = identityDecision(await readVerification(dojah, body.reference, fetchImpl), body.reference);
      if (decision.state !== 'verified') return reply(res, 200, { state: decision.state, message: decision.message });
      await assertKyc(call, accountId, decision.kyc);
      return reply(res, 200, { state: 'verified', message: 'Identity verified. You can now trade.' });
    }
    if (action === 'credit') {
      const today = new Date().toISOString().slice(0, 10);
      const result = await call(base + '/deposit', {
        method: 'POST', idempotencyKey: 'kete-virtual-credit-' + accountId + '-' + today,
        body: { amount: sandboxCredit, currency: 'USD', note: 'Kete sandbox virtual credit' }
      });
      return reply(res, 200, { mode: broker.mode, virtualBalance: Number(result.newSubBalance ?? result.targetBalance) || null });
    }
    if (!kycVerified(account)) {
      throw new RequestError(403, 'Complete identity verification before trading.', 'KYC_REQUIRED');
    }
    if (action === 'quote') return reply(res, 200, { mode: broker.mode, ...(await quoteOrder(call, broker.key, body, user.id, accountId)) });
    const order = await placeOrder(call, base, readConfirmation(body.confirmation, broker.key, user.id, accountId));
    return reply(res, 200, { mode: broker.mode, order: orderView(order) });
  } catch (error) {
    return reply(res, error instanceof RequestError ? error.status : 502, {
      error: error instanceof RequestError ? error.message : 'The broker connection is temporarily unavailable.',
      code: error instanceof RequestError ? error.code : undefined
    });
  }
}
