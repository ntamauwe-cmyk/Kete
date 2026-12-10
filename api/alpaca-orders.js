import { buildPaperOrder, PaperOrderInputError, paperCanCancel, paperOrderReference } from '../alpaca-order-details.js';
import { requireAdmin, requireVerifiedDevice, RequestError } from './mystocks-sandbox.js';

const paper = 'https://paper-api.alpaca.markets/v2';
const brokerId = /^[\w-]{1,80}$/;
const advancedOrders = ['bracket', 'oto', 'oco'];
const temporary = () => new RequestError(502, 'Alpaca paper information is temporarily unavailable. Try refreshing.', 'PAPER_READ_FAILED');

async function send(headers, path, body, method = body ? 'POST' : 'GET') {
  return fetch(paper + path, {
    method,
    headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(body ? 8000 : 5000)
  });
}

async function read(headers, path, { allowMissing = false } = {}) {
  let response;
  try { response = await send(headers, path); }
  catch { throw temporary(); }
  if (allowMissing && response.status === 404) return null;
  if (response.status === 429) throw new RequestError(429, 'Alpaca is limiting paper requests. Try again shortly.', 'PAPER_RATE_LIMIT');
  if (!response.ok) throw temporary();
  const data = await response.json().catch(() => null);
  if (!data || typeof data !== 'object') throw temporary();
  return data;
}

function formatOrder(row, includeLegs = true) {
  return {
    id: row.id, reference: row.client_order_id, symbol: row.symbol, side: row.side,
    type: row.type ?? row.order_type, orderClass: row.order_class || 'simple', quantity: row.qty,
    filled: row.filled_qty, fillPrice: row.filled_avg_price, status: row.status,
    limitPrice: row.limit_price, stopPrice: row.stop_price, timeInForce: row.time_in_force,
    submittedAt: row.submitted_at ?? row.created_at,
    legs: includeLegs && Array.isArray(row.legs) ? row.legs.map(leg => formatOrder(leg, false)) : []
  };
}

function isOrder(row) {
  return typeof row?.id === 'string' && brokerId.test(row.id) && typeof row.status === 'string';
}

async function findOrder(headers, reference) {
  const query = new URLSearchParams({ client_order_id: reference });
  const row = await read(headers, '/orders:by_client_order_id?' + query, { allowMissing: true });
  if (!row) return null;
  if (!isOrder(row) || row.client_order_id !== reference) throw temporary();
  if (advancedOrders.includes(row.order_class) && !row.legs?.length) {
    const nested = await read(headers, '/orders/' + row.id + '?nested=true');
    if (!isOrder(nested) || nested.id !== row.id || nested.client_order_id !== reference) throw temporary();
    return nested;
  }
  return row;
}

function matches(expected, actual) {
  const className = actual.order_class || 'simple';
  const equalPrice = (a, b) => Number(a ?? 0) === Number(b ?? 0);
  const legs = Array.isArray(actual.legs) ? actual.legs : [];
  const profit = className === 'oco' ? actual.limit_price : legs.find(leg => leg.type === 'limit')?.limit_price;
  const stop = legs.find(leg => ['stop', 'stop_limit'].includes(leg.type))?.stop_price;
  return expected.symbol === actual.symbol && expected.side === actual.side && expected.order_class === className &&
    expected.type === (actual.type ?? actual.order_type) && Number(expected.qty) === Number(actual.qty) &&
    expected.time_in_force === actual.time_in_force &&
    (className === 'oco' || equalPrice(expected.limit_price, actual.limit_price)) &&
    equalPrice(expected.stop_price, actual.stop_price) && equalPrice(expected.take_profit?.limit_price, profit) &&
    equalPrice(expected.stop_loss?.stop_price, stop);
}

function confirmed(actual, expected) {
  if (!matches(expected, actual)) {
    throw new RequestError(409, 'An order already uses this reference. Check its status before placing another order.', 'ORDER_REFERENCE_CONFLICT');
  }
  return { order: formatOrder(actual) };
}

function readInput(body) {
  if (typeof body === 'string') {
    try { return JSON.parse(body); }
    catch { throw new PaperOrderInputError('Send valid paper order details.'); }
  }
  return body;
}

async function verifyAssetAndHoldings(headers, order) {
  const path = '/' + encodeURIComponent(order.symbol);
  const checkHoldings = order.side === 'sell' || order.order_class !== 'simple';
  const [asset, position] = await Promise.all([
    read(headers, '/assets' + path, { allowMissing: true }),
    checkHoldings ? read(headers, '/positions' + path, { allowMissing: true }) : null
  ]);
  if (asset?.symbol !== order.symbol || asset.class !== 'us_equity' || asset.status !== 'active' || asset.tradable !== true) {
    throw new RequestError(422, 'Choose an active US stock or ETF that Alpaca can trade.', 'ASSET_UNAVAILABLE');
  }
  if (order.side === 'sell' && (position?.side !== 'long' || !(Number(position.qty_available ?? position.qty) >= Number(order.qty)))) {
    throw new RequestError(422, 'The paper account has too few available shares for this sell order.', 'INSUFFICIENT_SHARES');
  }
  if (order.side === 'buy' && checkHoldings && position?.side === 'short') {
    throw new RequestError(422, 'Close the existing short paper position before attaching exits to a buy.', 'SHORT_POSITION_OPEN');
  }
}

async function place(headers, order) {
  const reference = order.client_order_id;
  const existing = await findOrder(headers, reference);
  if (existing) return { status: 200, data: confirmed(existing, order) };
  await verifyAssetAndHoldings(headers, order);

  let response;
  try { response = await send(headers, '/orders', order); }
  catch { /* A request timeout can leave a paper order open at Alpaca. */ }
  const result = await response?.json().catch(() => null);
  if (response?.ok && isOrder(result) && result.client_order_id === reference) {
    return { status: 201, data: { order: formatOrder(result) } };
  }

  const status = response?.status;
  const duplicate = /client[_ ]order[_ ]id.*(?:duplicate|already|unique)/i.test(result?.message ?? '');
  if (duplicate || !status || status >= 500 || [408, 409, 422].includes(status) || response?.ok) {
    const resolved = await findOrder(headers, reference).catch(() => null);
    if (resolved) return { status: 200, data: confirmed(resolved, order) };
  }
  if (status === 429) throw new RequestError(429, 'Alpaca is limiting paper requests. Try again shortly.', 'PAPER_RATE_LIMIT');
  if ([400, 401, 403, 404, 422].includes(status) && !duplicate) {
    const message = status === 403 ? 'Alpaca declined the paper order. Check buying power, available shares and open orders.' :
      status === 422 ? 'Alpaca declined the paper order. Check order prices and their distance from the current market.' :
      'Alpaca declined the paper order. Check the paper connection and order details.';
    throw new RequestError(422, message, 'ORDER_REJECTED');
  }
  return {
    status: 502,
    data: { code: 'ORDER_UNCONFIRMED', reference, error: 'Alpaca has yet to confirm the paper order. Check its reference or the Alpaca paper dashboard before placing another order.' }
  };
}

async function snapshot(headers) {
  const [account, positions, orders] = await Promise.all([
    read(headers, '/account'),
    read(headers, '/positions'),
    read(headers, '/orders?status=all&limit=50&nested=true&direction=desc&asset_class=us_equity')
  ]);
  if (typeof account.status !== 'string' || !Array.isArray(positions) || !Array.isArray(orders)) throw temporary();
  return {
    account: { cash: account.cash, equity: account.equity, buyingPower: account.buying_power, currency: account.currency,
      status: account.status, tradingBlocked: Boolean(account.trading_blocked || account.account_blocked) },
    positions: positions.filter(row => row.asset_class === 'us_equity').map(row => ({ symbol: row.symbol, side: row.side,
      quantity: row.qty, available: row.qty_available, price: row.current_price, value: row.market_value, gain: row.unrealized_pl,
      avgEntryPrice: row.avg_entry_price ?? null, lastdayPrice: row.lastday_price ?? null })),
    orders: orders.filter(isOrder).map(row => formatOrder(row)),
    checkedAt: new Date().toISOString()
  };
}

async function cancelPaperOrder(headers, reference) {
  if (typeof reference !== 'string' || !paperOrderReference.test(reference)) {
    throw new PaperOrderInputError('Choose an open order submitted from Kete.');
  }
  const order = await findOrder(headers, reference);
  if (!order) throw new RequestError(404, 'Alpaca has yet to show an order for this reference.', 'ORDER_NOT_FOUND');
  if (!paperCanCancel(order.status)) return { order: formatOrder(order), cancellationRequested: false };
  const response = await send(headers, '/orders/' + encodeURIComponent(order.id), undefined, 'DELETE').catch(() => null);
  const latest = await findOrder(headers, reference).catch(() => null);
  if (response?.status !== 204 && (!latest || paperCanCancel(latest.status))) {
    throw new RequestError(409, 'Alpaca has yet to confirm the cancellation. Refresh the order status.', 'CANCEL_UNCONFIRMED');
  }
  return { order: formatOrder(latest || order), cancellationRequested: response?.status === 204 };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const { ALPACA_PAPER_KEY_ID: key, ALPACA_PAPER_SECRET_KEY: secret, ALPACA_PAPER_OWNER_USER_ID: owner } = process.env;
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !key || !secret || !owner) {
    return res.status(503).json({ error: 'Alpaca paper orders are available on the configured Preview branch.', code: 'PAPER_UNAVAILABLE' });
  }
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Use GET to read or POST to submit a paper order.', code: 'METHOD_NOT_ALLOWED' });
  }
  try {
    if (await requireAdmin(req) !== owner) throw new RequestError(403, 'This paper account belongs to another Kete user.', 'PAPER_OWNER_REQUIRED');
    const headers = { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, Accept: 'application/json' };
    if (req.method === 'POST') {
      await requireVerifiedDevice(req, 'alpaca_paper');
      const input = readInput(req.body);
      if (input?.action === 'cancel') return res.status(200).json(await cancelPaperOrder(headers, input.reference));
      if (input?.action !== 'submit') throw new PaperOrderInputError('Choose a paper order to submit.');
      const result = await place(headers, buildPaperOrder(input));
      return res.status(result.status).json(result.data);
    }
    const reference = req.query?.reference;
    if (reference === undefined) return res.status(200).json(await snapshot(headers));
    if (typeof reference !== 'string' || !paperOrderReference.test(reference)) throw new PaperOrderInputError('Enter a valid Kete paper order reference.');
    const order = await findOrder(headers, reference);
    if (!order) throw new RequestError(404, 'Alpaca has yet to show an order for this reference.', 'ORDER_NOT_FOUND');
    return res.status(200).json({ order: formatOrder(order) });
  } catch (error) {
    if (error instanceof PaperOrderInputError) return res.status(400).json({ error: error.message, code: 'INVALID_ORDER' });
    if (error instanceof RequestError) return res.status(error.status).json({ error: error.message, code: error.code ?? 'PAPER_ACCESS_ERROR' });
    return res.status(502).json({ error: 'Alpaca paper information is temporarily unavailable. Try refreshing.' });
  }
}
