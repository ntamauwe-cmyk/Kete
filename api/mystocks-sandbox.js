import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { reconcileMyStocksValue } from '../mystocks-portfolio-value.js';
import { latestMyStocksDailyResult, myStocksPerformanceHistory, overallMyStocksResult } from '../mystocks-portfolio-performance.js';
import { requiresSecondFactor } from '../mfa-session.js';
import { DeviceVerificationError, reportBlockedOrder, requireTrustedDevice } from '../device-security.js';
import { serviceHealth } from './_broker-health.js';

export const identifierPattern = /^[A-Za-z0-9_-]{1,80}$/;
export const symbolPattern = /^[A-Z0-9][A-Z0-9._:-]{0,31}$/;
export const referencePattern = /^kete-[a-f0-9]{48}$/;
export const sandboxRoot = 'https://mystocks.africa/api/sandbox/v1/partner';
export const authRoot = 'https://hfopxognxnydxkbhiiuz.supabase.co';
export const publishableKey = 'sb_publishable_b5pomcdm-Jl8CtQUQDWPww_cd2wKfDq';
const maxOrders = 50;
const starterAmount = 1000;
const creditReference = 'Kete sandbox starter credit v1';
const identifier = /^[A-Za-z0-9_-]{1,80}$/;
const tradeSymbol = /^[A-Z0-9][A-Z0-9._:-]{0,31}$/;
const keteReference = /^kete-[a-f0-9]{48}$/;

const messages = {
  INSUFFICIENT_FUNDS: 'The account needs more buying power for this order.',
  INSUFFICIENT_HOLDINGS: 'The account does not have enough units to sell.',
  KYC_REQUIRED: 'MyStocks requires another verification step for this operation.',
  MARKET_CLOSED: 'The selected market is closed.',
  QUOTE_EXPIRED: 'This quote expired. Get a new quote to continue.',
  QUOTE_NOT_FOUND: 'This quote is no longer available. Get a new quote.',
  QUOTE_ALREADY_USED: 'This quote was already used. Check your order history.',
  CUSTOMER_IDENTITY_CONFLICT: 'MyStocks found conflicting accounts for this investor. Kete support must resolve them.',
  RATE_LIMITED: 'MyStocks is limiting requests. Try again shortly.'
};

export class RequestError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function reply(res, status, value) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(value));
}

// Confirms a signed-in Kete investor with a confirmed email (and second factor when enrolled).
export async function requireSignedIn(req) {
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string' || !/^Bearer [\w.-]+$/.test(authorization)) {
    throw new RequestError(401, 'Sign in to continue.');
  }
  const headers = { apikey: publishableKey, Authorization: authorization };
  const userResponse = await fetch(authRoot + '/auth/v1/user', { headers, signal: AbortSignal.timeout(6000) });
  if (!userResponse.ok) {
    if (userResponse.status >= 500) throw new RequestError(503, 'Kete account verification is temporarily unavailable.');
    throw new RequestError(401, 'Sign in again to continue.');
  }
  const user = await userResponse.json();
  if (!user.email_confirmed_at || !/^[a-f0-9-]{36}$/i.test(user.id)) {
    throw new RequestError(403, 'Confirm your email before opening the test workspace.');
  }
  if (process.env.VITE_KETE_AUTHENTICATOR_ENABLED === 'true' && requiresSecondFactor(user, authorization.slice(7))) {
    throw new RequestError(403, 'Verify your sign-in with your authenticator to continue.', 'SECOND_FACTOR_REQUIRED');
  }
  return { user, headers };
}

export async function requireAdmin(req) {
  const { user, headers } = await requireSignedIn(req);
  const result = await fetch(authRoot + '/rest/v1/kete_admins?select=user_id&user_id=eq.' + user.id, {
    headers, signal: AbortSignal.timeout(6000)
  });
  if (!result.ok) throw new RequestError(503, 'Kete could not verify administrator access.');
  const rows = await result.json();
  if (!Array.isArray(rows) || rows[0]?.user_id !== user.id) {
    throw new RequestError(403, 'This workspace requires a Kete administrator.');
  }
  return user.id;
}

export function providerClient(key, root = sandboxRoot) {
  return async (path, { method = 'GET', body, idempotencyKey, timeoutMs = 8500 } = {}) => {
    let response;
    try {
      response = await fetch(root + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + key,
          Accept: 'application/json',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch {
      const message = method === 'GET' ? 'MyStocks did not respond. Try refreshing.' :
        'MyStocks did not confirm the request. Check recent activity before trying again.';
      throw new RequestError(502, message, 'PROVIDER_TIMEOUT');
    }
    const result = await response.json().catch(() => null);
    if (response.ok && result) return result;
    const code = String(result?.error?.code ?? result?.code ?? '').toUpperCase();
    const message = Object.hasOwn(messages, code) ? messages[code] :
      response.status === 429 ? messages.RATE_LIMITED :
      response.status === 409 ? 'MyStocks reported a conflict. Check your latest account activity.' :
      'MyStocks could not complete this request. Check the instrument and account status.';
    const handled = [400, 404, 409, 422, 429].includes(response.status) ? response.status : 502;
    throw new RequestError(handled, message, Object.hasOwn(messages, code) ? code : 'PROVIDER_ERROR');
  };
}

export async function findAccount(call, externalId) {
  const result = await call('/users?' + new URLSearchParams({ externalId, limit: '2' }));
  const records = result.accounts ?? result.users;
  if (!Array.isArray(records)) throw new RequestError(502, 'MyStocks returned an unreadable account list.');
  const matches = records.filter(row => row.externalId === externalId);
  if (matches.length > 1) throw new RequestError(409, messages.CUSTOMER_IDENTITY_CONFLICT);
  return matches[0] ?? null;
}

export function accountPath(account, externalId) {
  const id = account?.subAccountId ?? account?.userId;
  if (!identifier.test(id ?? '') || account.externalId !== externalId) {
    throw new RequestError(502, 'MyStocks did not return a matching account.');
  }
  return '/users/' + id;
}

const finite = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) &&
  Number.isFinite(Number(value)) ? Number(value) : null;
const date = value => Number.isFinite(Date.parse(value)) ? value : null;
const symbolKey = row => String(row.symbol ?? '').toUpperCase();

export function orderView(order) {
  const status = order.canonicalStatus ?? order.status;
  const execution = status === 'COMPLETED' ? 'FILLED' : status === 'PROCESSING' ? 'PENDING' : status;
  return {
    id: order.orderId, symbol: order.symbol, exchange: order.exchange, side: order.type,
    reference: keteReference.test(order.clientOrderId ?? '') ? order.clientOrderId : null,
    execution, settlement: order.settlementStatus, rejectionCode: order.rejectionCode,
    units: finite(order.quantity), filled: finite(order.filledQuantity ?? (execution === 'FILLED' ? order.quantity : 0)),
    fee: finite(order.fee), total: finite(order.totalAmount ?? order.totalCost ?? order.estimatedProceeds),
    placedAt: date(order.createdAt), settledAt: date(order.settledAt)
  };
}

function reconcile(holdings, orders, historyComplete) {
  const bySymbol = new Map();
  const getLine = symbol => {
    if (!bySymbol.has(symbol)) bySymbol.set(symbol, { symbol, reportedUnits: 0, netFilledUnits: 0 });
    return bySymbol.get(symbol);
  };
  for (const position of holdings) {
    if (position.units === null || !position.symbol) return { state: 'Incomplete', lines: [] };
    getLine(symbolKey(position)).reportedUnits += position.units;
  }
  for (const order of orders) {
    if (order.filled === null || !order.symbol || !['BUY', 'SELL'].includes(order.side)) {
      return { state: 'Incomplete', lines: [] };
    }
    getLine(symbolKey(order)).netFilledUnits += order.side === 'SELL' ? -order.filled : order.filled;
  }
  const lines = [...bySymbol.values()].map(line => ({
    ...line, difference: Number((line.reportedUnits - line.netFilledUnits).toFixed(8))
  }));
  return {
    state: !historyComplete || !orders.length ? 'Incomplete' : lines.some(line => Math.abs(line.difference) >= 0.000001) ? 'Differences found' : 'Matched',
    lines
  };
}

export async function snapshot(call, base, account) {
  const [balance, portfolio, history, performance] = await Promise.all([
    call(base + '/buying-power'),
    call(base + '/portfolio'),
    call(base + '/orders?limit=' + maxOrders),
    call(base + '/portfolio/performance?period=ALL', { timeoutMs: 3000 }).catch(() => null)
  ]);
  if (!Array.isArray(portfolio.holdings) || !Array.isArray(history.orders)) {
    throw new RequestError(502, 'MyStocks returned incomplete portfolio records.');
  }
  const orders = history.orders.map(orderView);
  const holdings = portfolio.holdings.map(row => ({
    symbol: row.symbol, name: row.stockName, exchange: row.exchange, currency: row.currency,
    assetType: row.assetType,
    units: finite(row.units), localPrice: finite(row.localPrice), valueUsd: finite(row.currentValue),
    gainUsd: finite(row.unrealisedPnl), investedUsd: finite(row.investedCapital),
    asOf: date(row.asOf ?? row.lastPriceUpdate), stale: row.stale === true,
    valued: row.valuationAvailable !== false
  }));
  const complete = history.hasMore !== true && !history.nextCursor &&
    (Number.isFinite(history.total) ? history.total <= orders.length : orders.length < maxOrders);
  const cash = finite(balance.cashBalanceUsd);
  const settlements = Array.isArray(balance.settlements) ? balance.settlements.flatMap(entry => {
    const amount = finite(entry?.amountUsd);
    const settlesOn = date(entry?.settlesOn);
    return amount === null || !settlesOn ? [] : [{
      amount, settlesOn, symbol: entry.symbol, exchange: entry.exchange
    }];
  }) : null;
  return {
    account: { status: account.status, kyc: account.kycStatus },
    balances: {
      cash, buyingPower: finite(balance.buyingPowerUsd), unsettled: finite(balance.unsettledUsd),
      withdrawable: finite(balance.withdrawableUsd), pendingBuyEscrow: finite(balance.pendingBuyEscrowUsd),
      settlements
    },
    valuation: reconcileMyStocksValue(holdings, cash, portfolio.summary),
    performance: {
      available: Boolean(performance),
      daily: latestMyStocksDailyResult(performance),
      overall: overallMyStocksResult(performance),
      history: myStocksPerformanceHistory(performance)
    },
    orders, holdings, historyComplete: complete, reconciliation: reconcile(holdings, orders, complete),
    checkedAt: new Date().toISOString()
  };
}

function signIntent(intent, key, userId, accountId) {
  const body = Buffer.from(JSON.stringify(intent)).toString('base64url');
  const signature = createHmac('sha256', key)
    .update('kete-sandbox-order:' + userId + ':' + accountId + ':' + body)
    .digest('base64url');
  return body + '.' + signature;
}

export function referenceFor(accountId, quoteId) {
  return 'kete-' + createHash('sha256').update(accountId + ':' + quoteId).digest('hex').slice(0, 48);
}

export async function findRecentOrder(call, base, symbol, reference) {
  const params = new URLSearchParams({ symbol, limit: String(maxOrders) });
  const history = await call(base + '/orders?' + params);
  if (!Array.isArray(history.orders)) throw new RequestError(502, 'MyStocks returned unreadable order history.');
  const matches = history.orders.filter(row => row?.clientOrderId === reference &&
    row.symbol === symbol && identifier.test(row.orderId ?? ''));
  if (matches.length > 1) throw new RequestError(502, 'MyStocks returned multiple orders for this reference.');
  return matches[0] ?? null;
}

export function readIntent(token, key, userId, accountId) {
  if (typeof token !== 'string' || token.length > 1600 || !/^[\w-]+\.[\w-]{43}$/.test(token)) {
    throw new RequestError(400, 'Get a MyStocks quote before confirming the order.');
  }
  const [body] = token.split('.');
  const intent = JSON.parse(Buffer.from(body, 'base64url').toString());
  const expected = signIntent(intent, key, userId, accountId);
  if (expected.length !== token.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(token))) {
    throw new RequestError(400, 'The quote could not be verified.');
  }
  if (intent.expiresAt <= Date.now()) throw new RequestError(409, messages.QUOTE_EXPIRED, 'QUOTE_EXPIRED');
  return intent;
}

export async function quoteOrder(call, key, body, userId, accountId) {
  const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
  const side = body.side;
  const units = body.units;
  if (!tradeSymbol.test(symbol) ||
      !['BUY', 'SELL'].includes(side) || !Number.isSafeInteger(units) || units < 1 || units > 1000000) {
    throw new RequestError(400, 'Enter a valid symbol, side and whole number of units.');
  }
  const params = new URLSearchParams({ subAccountId: accountId, type: side, quantity: String(units) });
  const quote = await call('/quote/' + encodeURIComponent(symbol) + '?' + params);
  const expiresAt = Date.parse(quote.quoteExpiresAt);
  const amount = finite(side === 'BUY' ? quote.totalCost : quote.estimatedProceeds);
  if (!identifier.test(quote.quoteId ?? '') || !Number.isFinite(expiresAt) || expiresAt <= Date.now() ||
      !tradeSymbol.test(quote.symbol ?? '') || amount === null) {
    throw new RequestError(502, 'MyStocks did not return a usable quote.');
  }
  const enough = side === 'BUY' ? quote.sufficientFunds === true : quote.sufficientHoldings === true;
  return {
    symbol: quote.symbol, name: quote.name, exchange: quote.exchange, side, units,
    currency: quote.currency, unitPrice: finite(quote.localPrice), grossUsd: finite(quote.gross),
    feeUsd: finite(quote.fee), amountUsd: amount, fxRate: finite(quote.fxRate),
    asOf: date(quote.asOf ?? quote.sourceUpdatedAt), stale: Boolean(quote.stale),
    expiresAt, enough,
    heldUnits: side === 'SELL' ? finite(quote.units) : null,
    reference: enough ? referenceFor(accountId, quote.quoteId) : null,
    confirmation: enough ? signIntent({ quoteId: quote.quoteId, symbol: quote.symbol, side, units, expiresAt }, key, userId, accountId) : null
  };
}

export async function catalog(call, body) {
  const assetClass = body.assetClass ?? '';
  if (!['', 'STOCK', 'ETF', 'BOND'].includes(assetClass)) throw new RequestError(400, 'Choose a supported asset class.');
  const params = new URLSearchParams({ limit: '12' });
  if (assetClass) params.set('assetClass', assetClass);
  if (body.orderable === true) {
    params.set('assetClass', 'STOCK');
    params.set('tradable', 'true');
  }
  if (typeof body.search === 'string' && body.search) params.set('search', body.search.trim().slice(0, 80));
  if (typeof body.cursor === 'string' && body.cursor) params.set('cursor', body.cursor.slice(0, 500));
  const page = await call('/assets?' + params);
  if (!Array.isArray(page.data)) throw new RequestError(502, 'MyStocks returned an unreadable instrument catalogue.');
  return {
    assets: page.data.filter(item => item && (body.orderable !== true || item.tradable === true)).map(item => ({
      assetId: item.assetId, sourceId: item.sourceId, name: item.name, symbol: item.symbol,
      assetClass: item.assetClass, exchange: item.exchange, exchangeMic: item.exchangeMic,
      currency: item.currency, instrumentType: item.instrumentType
    })),
    nextCursor: page.hasMore ? page.nextCursor : null
  };
}

export function readConfirmation(token, key, userId, accountId) {
  try { return readIntent(token, key, userId, accountId); }
  catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'The quote could not be verified.');
  }
}

// Submits a quote-confirmed MARKET order once; a lost response is recovered by its reference, never resubmitted.
export async function placeOrder(call, base, intent) {
  const accountId = base.slice('/users/'.length);
  const reference = referenceFor(accountId, intent.quoteId);
  let order;
  try {
    order = await call(base + '/trade', {
      method: 'POST', idempotencyKey: reference,
      body: { symbol: intent.symbol, type: intent.side, quantity: intent.units, quoteId: intent.quoteId, orderType: 'MARKET', clientOrderId: reference }
    });
  } catch (error) {
    if (error.code === 'QUOTE_EXPIRED' || (error.status < 500 && error.status !== 409)) throw error;
  }
  if (!identifier.test(order?.orderId ?? '')) {
    order = await findRecentOrder(call, base, intent.symbol, reference).catch(() => null);
  }
  if (!order) throw new RequestError(409, 'MyStocks has not confirmed the order. Check its status before submitting again.', 'ORDER_UNCONFIRMED');
  if (order.clientOrderId && order.clientOrderId !== reference) {
    throw new RequestError(502, 'MyStocks returned a different order reference.', 'ORDER_UNCONFIRMED');
  }
  return { ...order, clientOrderId: reference };
}

// Order submission and funding require a session from a device verified by email link.
export async function requireVerifiedDevice(req, route, fetchImpl = fetch) {
  const options = { authRoot, publishableKey, fetchImpl };
  try {
    return await requireTrustedDevice(req.headers.authorization, options);
  } catch (error) {
    if (!(error instanceof DeviceVerificationError)) throw error;
    if (['unverified', 'unregistered'].includes(error.deviceStatus)) await reportBlockedOrder(req.headers.authorization, route, options);
    throw new RequestError(error.status, error.message, error.code);
  }
}

export default async function handler(req, res) {
  const key = process.env.MYSTOCKS_SANDBOX_API_KEY;
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !key?.startsWith('sk_sandbox_')) {
    return reply(res, 503, { error: 'The MyStocks test workspace is available on the configured Preview branch.' });
  }
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST for the MyStocks test workspace.' });

  try {
    const userId = await requireAdmin(req);
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, 'Provide a JSON request.');
    const { action } = body;
    if (!['catalog', 'snapshot', 'create', 'credit', 'quote', 'submit', 'lookup'].includes(action)) {
      throw new RequestError(400, 'Unknown test workspace action.');
    }
    if (['create', 'credit', 'submit'].includes(action)) await requireVerifiedDevice(req, 'mystocks_' + action);
    const call = providerClient(key);
    if (action === 'catalog') return reply(res, 200, await catalog(call, body));
    const service = await serviceHealth(call, sandboxRoot);
    if (['create', 'credit', 'quote', 'submit'].includes(action) && service.paused) {
      throw new RequestError(503, service.message, 'PROVIDER_PAUSED');
    }
    const externalId = 'kete-sandbox-' + userId;
    let account = await findAccount(call, externalId);
    if (action === 'create' && !account) {
      account = await call('/auto-register', {
        method: 'POST', idempotencyKey: 'kete-create-' + userId,
        body: { uid: externalId, name: 'Kete test investor' }
      });
    }
    if (!account) {
      if (action === 'snapshot') return reply(res, 200, { service, account: null });
      throw new RequestError(409, 'Open your test account first.');
    }
    const base = accountPath(account, externalId);
    const accountId = base.slice('/users/'.length);
    if (action === 'snapshot' || action === 'create') return reply(res, 200, { service, ...(await snapshot(call, base, account)) });
    if (action === 'lookup') {
      if (typeof body.symbol !== 'string' || !tradeSymbol.test(body.symbol) ||
          typeof body.reference !== 'string' || !keteReference.test(body.reference)) {
        throw new RequestError(400, 'Choose an order reference from this workspace.');
      }
      const order = await findRecentOrder(call, base, body.symbol, body.reference);
      return reply(res, 200, { order: order ? orderView(order) : null });
    }
    if (String(account.status).toLowerCase() !== 'active') throw new RequestError(409, 'The MyStocks test account must be active.');
    if (action === 'credit') {
      const today = new Date().toISOString().slice(0, 10);
      const result = await call(base + '/deposit', {
        method: 'POST', idempotencyKey: 'kete-virtual-credit-' + accountId + '-' + today,
        body: { amount: starterAmount, currency: 'USD', note: creditReference }
      });
      return reply(res, 200, { virtualBalance: finite(result.newSubBalance ?? result.targetBalance) });
    }
    if (action === 'quote') return reply(res, 200, await quoteOrder(call, key, body, userId, accountId));
    const order = await placeOrder(call, base, readConfirmation(body.confirmation, key, userId, accountId));
    return reply(res, 200, { order: orderView(order) });
  } catch (error) {
    return reply(res, error instanceof RequestError ? error.status : 502, {
      error: error instanceof RequestError ? error.message : 'The test workspace is temporarily unavailable.',
      code: error instanceof RequestError ? error.code : undefined
    });
  }
}
