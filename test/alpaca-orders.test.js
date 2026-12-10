import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/alpaca-orders.js';
import { buildPaperOrder } from '../alpaca-order-details.js';

const owner = '1a011000-0000-4000-8000-000000000001';
const reference = 'kete-a7110000-0000-4000-8000-000000000001';
const env = {
  ALPACA_PAPER_OWNER_USER_ID: owner,
  ALPACA_PAPER_KEY_ID: 'test-key',
  ALPACA_PAPER_SECRET_KEY: 'test-secret',
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: 'kete-brand-assets'
};
const buy = { action: 'submit', symbol: 'AAPL', side: 'buy', type: 'market', qty: '2', timeInForce: 'day', reference };
const asset = { symbol: 'AAPL', class: 'us_equity', status: 'active', tradable: true };
const position = { symbol: 'AAPL', side: 'long', asset_class: 'us_equity', qty: '5', qty_available: '3', market_value: '500',
  current_price: '100', lastday_price: '104', avg_entry_price: '125.5' };
const order = { id: 'order-1', client_order_id: reference, symbol: 'AAPL', status: 'accepted', type: 'market', side: 'buy',
  qty: '2', filled_qty: '0', time_in_force: 'day', asset_class: 'us_equity' };

function server(t, overrides = {}) {
  const saved = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env, overrides.env);
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const requests = [];
  const posts = [];
  const deletes = [];
  const reports = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const target = new URL(url);
    requests.push(target.href);
    if (target.pathname === '/auth/v1/user') return Response.json({ id: overrides.user ?? owner, email_confirmed_at: '2026-01-01' });
    if (target.pathname === '/rest/v1/kete_admins') return Response.json(overrides.admin === false ? [] : [{ user_id: overrides.user ?? owner }]);
    if (target.pathname === '/rest/v1/rpc/kete_session_device_status') {
      assert.equal(options.method, 'POST');
      assert.match(options.headers.Authorization, /^Bearer /);
      if (overrides.device === 'down') return Response.json({}, { status: 404 });
      return Response.json({ status: overrides.device ?? 'verified', device_id: 'device-one' });
    }
    if (target.pathname === '/rest/v1/rpc/kete_record_security_event') {
      reports.push(JSON.parse(options.body));
      return new Response(null, { status: 204 });
    }
    assert.equal(target.origin, 'https://paper-api.alpaca.markets');
    assert.equal(options.headers['APCA-API-KEY-ID'], 'test-key');
    assert.equal(options.headers['APCA-API-SECRET-KEY'], 'test-secret');
    assert.equal(options.redirect, 'error');
    if (options.method === 'DELETE') {
      deletes.push(target.pathname);
      return new Response(null, { status: 204 });
    }
    if (options.method === 'POST') {
      assert.equal(target.pathname, '/v2/orders');
      const body = JSON.parse(options.body);
      posts.push(body);
      return overrides.submit ? overrides.submit(body) : Response.json({ ...order, ...body });
    }
    if (target.pathname === '/v2/orders:by_client_order_id') {
      assert.equal(target.searchParams.get('client_order_id'), reference);
      const found = overrides.find?.(posts.length);
      return found ? Response.json(found) : Response.json({}, { status: 404 });
    }
    if (target.pathname === '/v2/assets/AAPL') return Response.json(overrides.asset ?? asset);
    if (target.pathname === '/v2/positions/AAPL') return Response.json(overrides.position ?? position);
    if (target.pathname === '/v2/account') return Response.json({ currency: 'USD', status: 'ACTIVE', cash: '10000', equity: '11000', buying_power: '20000', account_number: 'private' });
    if (target.pathname === '/v2/positions') return Response.json([position]);
    if (target.pathname === '/v2/orders') {
      assert.equal(target.searchParams.get('nested'), 'true');
      return Response.json([{ ...order, legs: [{ ...order, id: 'stop-1', type: 'stop', stop_price: '100', side: 'sell' }] }]);
    }
    throw new Error(`Unexpected upstream request ${url}`);
  });
  async function call({ method = 'GET', query = {}, body, token = 'Bearer preview-admin' } = {}) {
    const headers = new Map();
    const response = {
      setHeader(name, value) { headers.set(name, value); },
      status(status) { this.statusCode = status; return this; },
      json(payload) { this.body = payload; return this; }
    };
    await handler({ method, query, body, headers: { authorization: token } }, response);
    return { status: response.statusCode, body: response.body, headers };
  }
  return { call, requests, posts, deletes, reports };
}

test('cancel resolves a Kete reference and reports the order status returned by Alpaca', async t => {
  let reads = 0;
  const { call, deletes } = server(t, { find: () => ({ ...order, status: ++reads === 1 ? 'accepted' : 'canceled' }) });
  const result = await call({ method: 'POST', body: { action: 'cancel', reference } });
  assert.equal(result.status, 200);
  assert.equal(result.body.order.status, 'canceled');
  assert.deepEqual(deletes, ['/v2/orders/order-1']);
  await call({ method: 'POST', body: { action: 'cancel', reference } });
  assert.equal(deletes.length, 1);
});

test('builds whole-share market, limit, stop, OTO, bracket and OCO orders', () => {
  assert.deepEqual(buildPaperOrder(buy), {
    symbol: 'AAPL', side: 'buy', type: 'market', qty: '2', order_class: 'simple', time_in_force: 'day',
    client_order_id: reference, extended_hours: false
  });
  const limit = buildPaperOrder({ ...buy, type: 'limit', limitPrice: '190.00' });
  assert.equal(limit.limit_price, '190');
  const fractionalPrice = buildPaperOrder({ ...buy, type: 'limit', limitPrice: '.5731' });
  assert.equal(fractionalPrice.limit_price, '0.5731');
  const stop = buildPaperOrder({ ...buy, side: 'sell', type: 'stop', stopLoss: '180' });
  assert.equal(stop.stop_price, '180');
  assert.equal(stop.position_intent, 'sell_to_close');
  const oto = buildPaperOrder({ ...buy, takeProfit: '210' });
  assert.equal(oto.order_class, 'oto');
  assert.deepEqual(oto.take_profit, { limit_price: '210' });
  const bracket = buildPaperOrder({ ...buy, type: 'limit', timeInForce: 'gtc', limitPrice: '190', stopLoss: '180', takeProfit: '210' });
  assert.equal(bracket.order_class, 'bracket');
  assert.deepEqual(bracket.stop_loss, { stop_price: '180' });
  const oco = buildPaperOrder({ ...buy, side: 'sell', type: 'oco', stopLoss: '180', takeProfit: '210' });
  assert.equal(oco.order_class, 'oco');
  assert.equal(oco.type, 'limit');
  assert.equal(oco.limit_price, undefined);
  assert.deepEqual(oco.take_profit, { limit_price: '210' });
});

test('rejects malformed inputs and combinations that the ticket cannot safely submit', () => {
  const invalid = [
    { reference: 'unexpected' }, { symbol: '../account' }, { qty: '1.5' }, { qty: '0' }, { qty: '1e3' },
    { qty: {} }, { type: 'trailing_stop' }, { type: 'stop', stopLoss: '180' }, { type: 'limit', limitPrice: '2.001' },
    { type: 'limit', limitPrice: '1e2' }, { type: 'limit', limitPrice: '0.12345' }, { type: 'limit' }, { limitPrice: '190' },
    { type: 'limit', limitPrice: '190', stopLoss: '189.999' }, { type: 'limit', limitPrice: '190', stopLoss: '190' },
    { takeProfit: '100', stopLoss: '101' }, { side: 'sell', type: 'oco', stopLoss: '0.3424', takeProfit: '0.35' },
    { side: 'sell', type: 'market', stopLoss: '190' }, { side: 'sell', type: 'oco', stopLoss: '190' }, { timeInForce: 'ioc' }
  ];
  for (const fields of invalid) assert.throws(() => buildPaperOrder({ ...buy, ...fields }), undefined, JSON.stringify(fields));
});

test('fails closed outside the permitted Preview, before accessing authentication or brokerage', async t => {
  const mock = server(t, { env: { VERCEL_ENV: 'production' } });
  assert.equal((await mock.call({ method: 'POST', body: buy })).status, 503);
  assert.deepEqual(mock.requests, []);
});

test('requires the paper account owner even when the signed-in user is an admin', async t => {
  const mock = server(t, { user: '1a011000-0000-4000-8000-000000000002' });
  assert.equal((await mock.call()).status, 403);
  assert.equal(mock.requests.length, 2);
});

test('rejects missing session and invalid order fields before reaching Alpaca', async t => {
  const mock = server(t);
  assert.equal((await mock.call({ token: '' })).status, 401);
  assert.equal((await mock.call({ method: 'POST', body: { ...buy, side: 'other' } })).status, 400);
  assert.equal(mock.requests.length, 3);
  assert.ok(mock.requests.every(url => !url.startsWith("https://paper-api.alpaca.markets")));
});

test('returns virtual cash, positions and current order leg status without account identifiers', async t => {
  const mock = server(t);
  const result = await mock.call();
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(result.body.account.cash, '10000');
  assert.equal(result.body.account.account_number, undefined);
  assert.equal(result.body.positions[0].available, '3');
  assert.deepEqual([result.body.positions[0].price, result.body.positions[0].lastdayPrice, result.body.positions[0].avgEntryPrice], ['100', '104', '125.5']);
  assert.equal(result.body.orders[0].legs[0].stopPrice, '100');
  assert.deepEqual(mock.posts, []);
});

test('posts a protected buy on the paper host and returns broker status and order reference', async t => {
  const mock = server(t);
  const result = await mock.call({ method: 'POST', body: { ...buy, stopLoss: '180', takeProfit: '210' } });
  assert.equal(result.status, 201);
  assert.equal(result.body.order.status, 'accepted');
  assert.equal(result.body.order.reference, reference);
  assert.equal(mock.posts[0].order_class, 'bracket');
});

test('requires available long positions for sales and only active tradable equity', async t => {
  const mock = server(t);
  const result = await mock.call({ method: 'POST', body: { ...buy, side: 'sell', qty: '4' } });
  assert.equal(result.status, 422);
  assert.equal(result.body.code, 'INSUFFICIENT_SHARES');
  assert.deepEqual(mock.posts, []);
});

test('rejects an unsupported asset before posting', async t => {
  const mock = server(t, { asset: { ...asset, class: 'crypto' } });
  assert.equal((await mock.call({ method: 'POST', body: buy })).status, 422);
  assert.deepEqual(mock.posts, []);
});

test('returns an already-known submission without reposting and refuses a changed order', async t => {
  const mock = server(t, { find: () => order });
  const found = await mock.call({ method: 'POST', body: buy });
  assert.equal(found.status, 200);
  assert.equal(found.body.order.id, 'order-1');
  const conflict = await mock.call({ method: 'POST', body: { ...buy, qty: '3' } });
  assert.equal(conflict.status, 409);
  assert.deepEqual(mock.posts, []);
});

test('reconciles a timed-out submission by its reference without reposting', async t => {
  const mock = server(t, { submit: () => { throw new Error('simulated timeout'); }, find: count => count ? order : null });
  const found = await mock.call({ method: 'POST', body: buy });
  assert.equal(found.status, 200);
  assert.equal(found.body.order.reference, reference);
  assert.equal(mock.posts.length, 1);
});

test('an unresolved submission provides a reference that can be checked using read-only lookup', async t => {
  const mock = server(t, { submit: () => { throw new Error('simulated timeout'); } });
  const result = await mock.call({ method: 'POST', body: JSON.stringify(buy) });
  assert.equal(result.status, 502);
  assert.equal(result.body.code, 'ORDER_UNCONFIRMED');
  assert.equal(result.body.reference, reference);
  const lookup = await mock.call({ query: { reference } });
  assert.equal(lookup.status, 404);
  assert.equal(lookup.body.code, 'ORDER_NOT_FOUND');
  assert.equal(mock.posts.length, 1);
});

test('reports rejected paper orders without exposing provider response details', async t => {
  const mock = server(t, { submit: () => Response.json({ message: 'private account number', code: 'unrecognized' }, { status: 403 }) });
  const result = await mock.call({ method: 'POST', body: buy });
  assert.equal(result.status, 422);
  assert.equal(result.body.code, 'ORDER_REJECTED');
  assert.equal(result.body.error.includes('private'), false);
  assert.equal(mock.posts.length, 1);
});

test('an unverified or unconfirmed device cannot submit or cancel a paper order and nothing reaches Alpaca', async t => {
  for (const device of ['unverified', 'revoked', 'unregistered', 'session_ended', 'held', 'down']) {
    const { call, posts, deletes, requests, reports } = server(t, { device });
    const submit = await call({ method: 'POST', body: { action: 'submit', ...buy } });
    const cancel = await call({ method: 'POST', body: { action: 'cancel', reference } });
    const expected = device === 'down' ? [503, 'DEVICE_CHECK_UNAVAILABLE']
      : device === 'held' ? [403, 'ACCOUNT_REVIEW_HOLD'] : [403, 'DEVICE_VERIFICATION_REQUIRED'];
    assert.deepEqual([submit.status, submit.body.code], expected);
    assert.deepEqual([cancel.status, cancel.body.code], expected);
    assert.equal(posts.length + deletes.length, 0);
    assert.equal(reports.length, ['unverified', 'unregistered'].includes(device) ? 2 : 0);
    assert.ok(requests.every(url => !url.startsWith('https://paper-api.alpaca.markets')));
    t.mock.restoreAll();
  }
});

test('reading the paper account does not require device verification', async t => {
  const { call } = server(t, { device: 'unverified' });
  const result = await call();
  assert.equal(result.status, 200);
});
