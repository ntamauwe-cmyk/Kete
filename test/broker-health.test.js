import assert from 'node:assert/strict';
import test from 'node:test';
import broker from '../api/broker.js';
import { assessHealth, clearHealthCache, serviceHealth } from '../api/_broker-health.js';
import { brokerList } from '../api/_brokers.js';

const now = Date.parse('2026-12-11T10:00:00Z');
const ok = { overallStatus: 'operational', services: [{ id: 'trading-api', status: 'operational' }], activeIncidents: [], maintenance: [] };

test('orders pause for outages, serious incidents and maintenance, using MyStocks status', () => {
  assert.equal(assessHealth(ok, now).state, 'operational');
  assert.equal(assessHealth({ ...ok, overallStatus: 'major_outage' }, now).paused, true);
  assert.equal(assessHealth({ ...ok, services: [{ id: 'trading-api', status: 'outage' }] }, now).paused, true);
  assert.equal(assessHealth({ ...ok, services: [{ id: 'docs-site', status: 'outage' }] }, now).paused, false, 'an unrelated outage does not pause orders');
  const incident = { title: 'Trading API degraded performance', severity: 'P1', status: 'investigating', affectedServices: ['trading-api'] };
  const serious = assessHealth({ ...ok, activeIncidents: [incident] }, now);
  assert.deepEqual([serious.paused, serious.message], [true, 'MyStocks is having a service problem (Trading API degraded performance). New orders are paused until it is resolved.']);
  assert.equal(assessHealth({ ...ok, activeIncidents: [{ ...incident, severity: 'P3' }] }, now).state, 'degraded');
  assert.equal(assessHealth({ ...ok, activeIncidents: [{ ...incident, status: 'resolved' }] }, now).state, 'operational');
  const window = { status: 'scheduled', scheduledStart: '2026-12-11T09:30:00Z', scheduledEnd: '2026-12-11T11:00:00Z' };
  assert.equal(assessHealth({ ...ok, maintenance: [window] }, now).message, 'MyStocks is in scheduled maintenance until 11:00 UTC. New orders are paused.');
  assert.equal(assessHealth({ ...ok, maintenance: [{ ...window, scheduledStart: '2026-12-11T12:00:00Z', scheduledEnd: '2026-12-11T13:00:00Z' }] }, now).paused, false);
  assert.deepEqual([assessHealth(null, now).state, assessHealth(null, now).paused], ['unknown', false], 'an unreachable status feed does not invent an outage');
});

test('status is cached per environment', async () => {
  clearHealthCache();
  let calls = 0;
  const call = async () => { calls++; return ok; };
  await serviceHealth(call, 'root-a', now);
  await serviceHealth(call, 'root-a', now + 30000);
  assert.equal(calls, 1);
  await serviceHealth(call, 'root-a', now + 61000);
  await serviceHealth(call, 'root-b', now + 61000);
  assert.equal(calls, 3);
});

const investor = '12345678-1234-4234-8234-123456789012';
const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test' };
async function call(body) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
  await broker({ method: 'POST', headers: { authorization: 'Bearer test-token' }, body }, res, preview);
  return res;
}

test('during an incident Kete refuses new orders before contacting the trading API, but still allows cancelling', async t => {
  clearHealthCache();
  const routes = [];
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: investor, email: 'i@example.com', email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/rpc/kete_session_device_status') return Response.json({ status: 'verified', device_id: 'd1' });
    const route = (options.method ?? 'GET') + ' ' + url.pathname.replace('/api/sandbox/v1/partner', '');
    routes.push(route);
    if (route === 'GET /sla') return Response.json({ ...ok, overallStatus: 'major_outage' });
    if (route === 'GET /users') return Response.json({ users: [{ subAccountId: 'usr_one', externalId: 'kete-' + investor, status: 'active', kycStatus: 'VERIFIED' }] });
    if (route === 'GET /users/usr_one/orders/ord_one') return Response.json({ orderId: 'ord_one', cancelable: true, status: 'WORKING' });
    if (route === 'DELETE /users/usr_one/orders/ord_one') return Response.json({ orderId: 'ord_one', status: 'CANCELLED' });
    throw new Error('Unexpected ' + route);
  });
  const quote = await call({ action: 'quote', symbol: 'SCOM.KE', side: 'BUY', units: 1 });
  assert.deepEqual([quote.code, quote.body.code], [503, 'PROVIDER_PAUSED']);
  assert.match(quote.body.error, /New orders are paused/);
  assert.ok(!routes.some(route => route.includes('/quote/') || route.endsWith('/trade')));
  const cancel = await call({ action: 'cancel', orderId: 'ord_one' });
  assert.deepEqual([cancel.code, cancel.body.order.execution], [200, 'CANCELLED']);
});

test('Alpaca is listed for US markets but stays off without a Broker API agreement', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('should not call'); });
  const list = brokerList(preview);
  assert.deepEqual(list.map(item => [item.id, item.mode]), [['mystocks', 'sandbox'], ['alpaca', 'off']]);
  assert.match(list[1].reason, /Broker API agreement/);
  const alpaca = await call({ action: 'status', broker: 'alpaca' });
  assert.deepEqual([alpaca.code, alpaca.body.mode], [503, 'off']);
  assert.equal((await call({ action: 'status', broker: 'other' })).code, 400);
  assert.equal(fetch.mock.callCount(), 0, 'no order is routed to another broker');
});
