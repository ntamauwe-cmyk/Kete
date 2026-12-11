import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import practice, { positionsFrom, practiceEnvironment, priceOrder, usableQuote } from '../api/practice.js';
import billing from '../api/billing.js';
import paystackWebhook from '../api/paystack-webhook.js';
import { billingEnvironment, hasPlus, subscriptionChange, verifyPaystack } from '../api/_paystack.js';
import { plusCard, practiceMarkup, practiceTicket } from '../practice-workspace.js';

const user = '12345678-1234-4234-8234-123456789012';
const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test', SUPABASE_SERVICE_ROLE_KEY: 'service' };
const now = Date.now();
const quoteRow = { symbol: 'SCOM.KE', name: 'Safaricom PLC', exchange: 'NSE', currency: 'KES', listingStatus: 'ACTIVE', price: 16.5, usdPrice: 0.1274, asOf: new Date(now - 900000).toISOString(), marketStatus: 'OPEN' };

test('practice needs its records store, and Production also needs display approval and a live price key', () => {
  assert.equal(practiceEnvironment(preview).mode, 'sandbox');
  assert.equal(practiceEnvironment({ ...preview, SUPABASE_SERVICE_ROLE_KEY: '' }).mode, 'off');
  const prod = { VERCEL_ENV: 'production', SUPABASE_SERVICE_ROLE_KEY: 's', PRACTICE_ENABLED: 'true', MYSTOCKS_LIVE_API_KEY: 'pk_live_x' };
  assert.equal(practiceEnvironment(prod).mode, 'off');
  assert.equal(practiceEnvironment({ ...prod, MYSTOCKS_PUBLIC_DISPLAY_APPROVED: 'true' }).mode, 'live');
});

test('fills use only recent, active, timed MyStocks prices; fees and positions add up', () => {
  assert.equal(usableQuote(quoteRow, now).usdPrice, 0.1274);
  assert.equal(usableQuote({ ...quoteRow, usdPrice: null }, now), null);
  assert.equal(usableQuote({ ...quoteRow, listingStatus: 'SUSPENDED' }, now), null);
  assert.equal(usableQuote({ ...quoteRow, asOf: new Date(now - 11 * 86400000).toISOString() }, now), null, 'a stale price is refused');
  assert.equal(usableQuote({ ...quoteRow, asOf: null, lastPriceUpdate: null }, now), null, 'a price without a time is refused');
  assert.deepEqual(priceOrder({ usdPrice: 0.1274 }, 'BUY', 1000), { gross: 127.4, fee: 0.9555, total: 128.3555 });
  assert.deepEqual(priceOrder({ usdPrice: 0.1274 }, 'SELL', 1000), { gross: 127.4, fee: 0.9555, total: 126.4445 });
  const lines = positionsFrom([
    { symbol: 'A', side: 'BUY', units: 10, total_usd: 100, executed_at: '2026-12-01' },
    { symbol: 'A', side: 'SELL', units: 4, total_usd: 50, executed_at: '2026-12-02' },
    { symbol: 'B', side: 'BUY', units: 1, total_usd: 5, executed_at: '2026-12-02' },
    { symbol: 'B', side: 'SELL', units: 1, total_usd: 6, executed_at: '2026-12-03' }
  ]);
  assert.deepEqual(lines.map(line => [line.symbol, line.units, line.costUsd]), [['A', 6, 60]]);
});

function fakeBackend(t, { trades = 0, plus = false, fillError } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method ?? 'GET';
    calls.push(method + ' ' + url.pathname + url.search);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: user, email: 'investor@example.com', email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/practice_accounts') return Response.json([{ user_id: user, starting_usd: 10000, cash_usd: 9000, started_at: '2026-12-01T00:00:00Z', reset_at: null, resets: 0 }]);
    if (url.pathname === '/rest/v1/kete_subscriptions') return Response.json(plus ? [{ status: 'active' }] : []);
    if (url.pathname === '/rest/v1/practice_trades') return Response.json(Array.from({ length: trades }, (_, id) => ({ id })));
    if (url.pathname === '/rest/v1/rpc/kete_practice_fill') {
      const args = JSON.parse(options.body);
      calls.push('fill ' + JSON.stringify(args));
      if (fillError) return Response.json({ message: fillError }, { status: 400 });
      return Response.json({ id: 7, total_usd: 0.26, cash_usd: 8999.74 });
    }
    if (url.pathname.endsWith('/market/quotes')) return Response.json({ data: [quoteRow] });
    throw new Error('Unexpected ' + method + ' ' + url.pathname);
  });
  return calls;
}
async function call(handler, body, env = preview) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
  await handler({ method: 'POST', headers: { authorization: 'Bearer token' }, body }, res, env);
  return res;
}

test('a practice trade fills at the server-read price, never one sent by the browser', async t => {
  const calls = fakeBackend(t);
  const res = await call(practice, { action: 'trade', symbol: 'SCOM.KE', side: 'BUY', units: 2, usdPrice: 0.0001, localPrice: 0.01 });
  assert.equal(res.code, 200);
  const fill = JSON.parse(calls.find(entry => entry.startsWith('fill ')).slice(5));
  assert.deepEqual([fill.p_usd_price, fill.p_local_price, fill.p_units, fill.p_observed_at], [0.1274, 16.5, 2, quoteRow.asOf]);
});

test('free practice stops at the monthly limit; Kete Plus does not; database refusals become clear messages', async t => {
  fakeBackend(t, { trades: 20 });
  const limited = await call(practice, { action: 'trade', symbol: 'SCOM.KE', side: 'BUY', units: 1 });
  assert.deepEqual([limited.code, limited.body.code], [429, 'TRADE_LIMIT']);
  t.mock.restoreAll();
  fakeBackend(t, { trades: 20, plus: true });
  assert.equal((await call(practice, { action: 'trade', symbol: 'SCOM.KE', side: 'BUY', units: 1 })).code, 200);
  t.mock.restoreAll();
  fakeBackend(t, { fillError: 'PRACTICE_INSUFFICIENT_UNITS' });
  const refused = await call(practice, { action: 'trade', symbol: 'SCOM.KE', side: 'SELL', units: 5 });
  assert.deepEqual([refused.code, refused.body.code], [409, 'INSUFFICIENT_UNITS']);
});

const secretKey = 'sk_test_secret';
const signingSecret = 'whsec_test_signing';
test('Paystack signatures: the current format with its time limit, and the older format', () => {
  const raw = Buffer.from('{"event":"charge.success"}');
  const t = Math.floor(now / 1000);
  const v1 = createHmac('sha512', signingSecret).update(t + '.').update(raw).digest('hex');
  assert.equal(verifyPaystack(raw, { 'paystack-signature': `t=${t},v1=whk_1:${v1}` }, { signingSecret, secretKey }, t), true);
  assert.equal(verifyPaystack(raw, { 'paystack-signature': `t=${t},v1=whk_1:${v1}` }, { signingSecret, secretKey }, t + 301), false, 'too old');
  assert.equal(verifyPaystack(Buffer.from('{}'), { 'paystack-signature': `t=${t},v1=whk_1:${v1}` }, { signingSecret, secretKey }, t), false);
  const legacy = createHmac('sha512', secretKey).update(raw).digest('hex');
  assert.equal(verifyPaystack(raw, { 'x-paystack-signature': legacy }, { secretKey }), true);
  assert.equal(verifyPaystack(raw, { 'x-paystack-signature': legacy.replace(/.$/, '0') === legacy ? legacy.replace(/.$/, '1') : legacy.replace(/.$/, '0') }, { secretKey }), false);
});

test('subscription events map to states, and Plus lasts to the end of a cancelled paid period', () => {
  const base = { customer: { customer_code: 'CUS_abc123' }, plan: { plan_code: 'PLN_plus1' }, subscription_code: 'SUB_xyz789' };
  assert.deepEqual(subscriptionChange({ event: 'subscription.create', data: { ...base, next_payment_date: '2027-01-11T00:00:00Z' } }, 'PLN_plus1'),
    { customer_code: 'CUS_abc123', subscription_code: 'SUB_xyz789', status: 'active', current_period_end: '2027-01-11T00:00:00.000Z' });
  assert.equal(subscriptionChange({ event: 'subscription.not_renew', data: base }, 'PLN_plus1').status, 'non-renewing');
  assert.equal(subscriptionChange({ event: 'subscription.disable', data: { ...base, status: 'complete' } }, 'PLN_plus1').status, 'completed');
  assert.equal(subscriptionChange({ event: 'invoice.payment_failed', data: base }, 'PLN_plus1').status, 'attention');
  assert.equal(subscriptionChange({ event: 'subscription.create', data: base }, 'PLN_other'), null, 'another plan changes nothing');
  assert.equal(hasPlus({ status: 'non-renewing', current_period_end: new Date(now + 86400000).toISOString() }, now), true);
  assert.equal(hasPlus({ status: 'non-renewing', current_period_end: new Date(now - 1000).toISOString() }, now), false);
  assert.equal(hasPlus({ status: 'pending' }, now), false);
  assert.equal(billingEnvironment({ VERCEL_ENV: 'production', PAYSTACK_PLAN_CODE: 'PLN_plus1', PAYSTACK_SECRET_KEY: 'sk_live_x' }).mode, 'off', 'live needs the switch');
});

const billingEnv = { ...preview, PAYSTACK_SECRET_KEY: secretKey, PAYSTACK_PLAN_CODE: 'PLN_plus1', PAYSTACK_WEBHOOK_SECRET: signingSecret };
test('checkout uses the Paystack plan, and a return only confirms a payment for this investor and plan', async t => {
  const writes = [];
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: user, email: 'investor@example.com', email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/kete_subscriptions' && (options.method ?? 'GET') === 'GET') return Response.json(writes.length ? [{ status: 'pending' }] : []);
    if (url.pathname === '/rest/v1/kete_subscriptions') { writes.push([options.method, JSON.parse(options.body)]); return Response.json([{ status: 'active' }]); }
    if (url.pathname === '/customer') return Response.json({ status: true, data: { customer_code: 'CUS_abc123' } });
    if (url.pathname === '/transaction/initialize') {
      const body = JSON.parse(options.body);
      assert.equal(body.plan, 'PLN_plus1');
      assert.equal(body.metadata.kete_user_id, user);
      return Response.json({ status: true, data: { authorization_url: 'https://checkout.paystack.com/abc', reference: 'ref_123456' } });
    }
    if (url.pathname === '/transaction/verify/ref_old123') return Response.json({ status: true, data: { status: 'success', plan: 'PLN_plus1', paid_at: '2026-01-01T00:00:00Z', metadata: { kete_user_id: user } } });
    if (url.pathname === '/transaction/verify/ref_new123') return Response.json({ status: true, data: { status: 'success', plan: 'PLN_plus1', paid_at: new Date().toISOString(), metadata: { kete_user_id: user } } });
    if (url.pathname === '/transaction/verify/ref_other1') return Response.json({ status: true, data: { status: 'success', plan: 'PLN_plus1', metadata: { kete_user_id: 'someone-else' } } });
    throw new Error('Unexpected ' + url.pathname);
  });
  const checkout = await call(billing, { action: 'subscribe' }, billingEnv);
  assert.deepEqual([checkout.code, checkout.body.url], [200, 'https://checkout.paystack.com/abc']);
  assert.deepEqual(writes[0][1].status, 'pending');
  const other = await call(billing, { action: 'verify', reference: 'ref_other1' }, billingEnv);
  assert.deepEqual([other.code, other.body.confirmed], [200, false]);
  assert.equal(writes.length, 1, 'no activation for another investor’s payment');
  const old = await call(billing, { action: 'verify', reference: 'ref_old123' }, billingEnv);
  assert.equal(old.body.confirmed, false, 'an old payment cannot re-activate Plus');
  const fresh = await call(billing, { action: 'verify', reference: 'ref_new123' }, billingEnv);
  assert.equal(fresh.body.confirmed, true);
});

test('Paystack webhooks need a valid signature and update the matching customer once recorded', async t => {
  const raw = Buffer.from(JSON.stringify({ event: 'subscription.create', data: { customer: { customer_code: 'CUS_abc123' }, plan: { plan_code: 'PLN_plus1' }, subscription_code: 'SUB_xyz789', next_payment_date: '2027-01-11T00:00:00Z' } }));
  const requests = [];
  const store = async (url, options) => { requests.push([options.method, url]); return Response.json([{ user_id: user }]); };
  const deliver = async (signature, env = billingEnv) => {
    const req = Readable.from([raw]);
    Object.assign(req, { method: 'POST', headers: { 'x-paystack-signature': signature } });
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
    await paystackWebhook(req, res, env, store);
    return res;
  };
  assert.equal((await deliver('0'.repeat(128))).code, 401);
  assert.equal(requests.length, 0);
  const ok = await deliver(createHmac('sha512', secretKey).update(raw).digest('hex'));
  assert.equal(ok.code, 200);
  assert.match(requests[0][1], /kete_billing_events\?on_conflict=digest/);
  assert.match(requests[1][1], /kete_subscriptions\?customer_code=eq\.CUS_abc123/);
});

test('the Practice page labels practice money and only offers checkout when billing is configured', () => {
  const data = { limits: { feeRate: 0.0075, plus: false, billing: false, tradesThisMonth: 3, freeTradesPerMonth: 20 },
    account: { startingUsd: 10000, cashUsd: 9000, totalUsd: null, startedAt: '2026-12-01' },
    positions: [{ symbol: '<b>', name: 'x', units: 1, costUsd: 1, localPrice: null, valueUsd: null }], trades: [] };
  const html = practiceMarkup(data);
  assert.match(html, /total is not shown/);
  assert.match(html, /&lt;b&gt;/);
  assert.match(plusCard(data.limits, null), /coming soon/);
  assert.match(plusCard({ ...data.limits, billing: true }, { plan: { amount: 1500, currency: 'NGN', interval: 'monthly' } }), /NGN\s?1,500\.00 per month/);
  assert.match(practiceTicket({ side: 'BUY', units: 1, symbol: 'SCOM.KE', localPrice: 16.5, currency: 'KES', gross: 0.13, fee: 0, total: 0.13, observedAt: quoteRow.asOf, marketStatus: 'CLOSED' }), /market closed/);
});

test('practice database: atomic fills, no overspending or overselling, investors read only their own records', { timeout: 120000 }, async () => {
  const read = path => readFileSync(new URL(`../supabase/${path}`, import.meta.url), 'utf8');
  const db = new PGlite();
  const other = '22222222-2222-4222-8222-222222222222';
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin; create schema auth; create schema kete_private;
    create table auth.users (id uuid primary key); insert into auth.users values ('${user}'), ('${other}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid $$;
    create function kete_private.investor_session_verified() returns boolean language sql stable as $$ select true $$;
    create table public.kete_admins (user_id uuid primary key);
    grant usage on schema auth, public, kete_private to authenticated, service_role; grant select on public.kete_admins to authenticated;
    grant execute on all functions in schema auth, kete_private to authenticated;`);
  await db.exec(read('migrations/20261211150000_practice_and_billing.sql'));
  await db.exec(`insert into public.practice_accounts (user_id, starting_usd, cash_usd) values ('${user}', 10000, 100), ('${other}', 10000, 10000)`);
  const fill = (side, units, price) => db.query(`select public.kete_practice_fill('${user}', 'SCOM.KE', 'Safaricom', 'NSE', 'KES', '${side}', ${units}, 16.5, ${price}, 0.5, now(), 'OPEN') r`);
  const bought = (await fill('BUY', 100, 0.5)).rows[0].r;
  assert.equal(Number(bought.cash_usd), 49.5);
  await assert.rejects(fill('BUY', 1000, 0.5), /PRACTICE_INSUFFICIENT_CASH/);
  await assert.rejects(fill('SELL', 101, 0.5), /PRACTICE_INSUFFICIENT_UNITS/);
  assert.equal(Number((await fill('SELL', 100, 0.6)).rows[0].r.cash_usd), 109);
  const as = async (uid, sql) => {
    await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid })]);
    await db.exec('set role authenticated');
    try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
  };
  assert.equal((await as(other, 'select count(*)::int n from public.practice_trades'))[0].n, 0);
  assert.equal((await as(user, 'select count(*)::int n from public.practice_trades'))[0].n, 2);
  await assert.rejects(as(user, `select public.kete_practice_fill('${user}', 'X', null, null, 'USD', 'BUY', 1, 1, 1, 0, now(), null)`), /permission denied/);
  await assert.rejects(as(user, `update public.practice_accounts set cash_usd = 1000000`), /permission denied/);
  await db.exec(read('rollbacks/20261211150000_practice_and_billing.down.sql'));
  assert.equal((await db.query(`select to_regclass('public.practice_trades') t`)).rows[0].t, null);
});
