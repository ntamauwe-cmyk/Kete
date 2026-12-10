import assert from 'node:assert/strict';
import test from 'node:test';
import { indexMarketQuotes, quoteForListing, quoteValues } from '../market-quotes.js';
import handler from '../api/mystocks-market.js';

test('MyStocks percentages are percentage points and are never multiplied by 100', () => {
  assert.deepEqual(quoteValues({ price: 16.5, changePct: 1.54 }), { price: 16.5, percent: 1.54 });
  assert.deepEqual(quoteValues({ price: 45, previousClose: 50 }), { price: 45, percent: -10 });
  assert.ok(Math.abs(quoteValues({ price: 16.5, previousClose: 16.25, changePct: 0.0154 }).percent - 1.53846) < 0.00001);
  assert.deepEqual(quoteValues({ price: null, changePct: 12 }), { price: null, percent: null });
});

test('a quote matches the listing exchange and currency as well as its ticker', () => {
  const quote = { symbol: 'TEST', exchange: 'NSE', exchangeMic: 'XNAI', currency: 'KES', price: 12 };
  const index = indexMarketQuotes([quote, { ...quote, exchange: 'NYSE', exchangeMic: 'XNYS', currency: 'USD', price: 22 }]);
  assert.equal(quoteForListing(index, { symbol: 'test', exchangeMic: 'XNAI', currency: 'KES' }), quote);
  assert.equal(quoteForListing(index, { symbol: 'TEST', exchange: 'NSE', currency: 'USD' }), null);
});

test('delayed quotes are available only to admins on the sandbox Preview unless display is approved', async t => {
  const env = {
    VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test',
    MYSTOCKS_PUBLIC_DISPLAY_APPROVED: 'false', MYSTOCKS_FIXED_INCOME_DISPLAY_APPROVED: 'false'
  };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const userId = '12345678-1234-1234-1234-123456789012';
  let administrator = false;
  let providerCalls = 0;
  let receivedBatches = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: userId, email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json(administrator ? [{ user_id: userId }] : []);
    assert.equal(url.origin, 'https://mystocks.africa');
    if (url.pathname === '/api/sandbox/v1/partner/bonds') return Response.json({
      bonds: [{ id: 'bill-2027', name: 'Treasury Bill', pricePerUnit: 96.25, faceValue: 100, currency: 'KES' }]
    });
    assert.equal(url.pathname, '/api/sandbox/v1/partner/market/quotes');
    assert.equal(options.redirect, 'error');
    assert.equal(url.searchParams.has('scope'), false);
    providerCalls++;
    const symbols = url.searchParams.get('symbols').split(',');
    receivedBatches.push(symbols);
    if (symbols.includes('FAIL.KE')) return Response.json({}, { status: 503 });
    return Response.json({ data: symbols.map(symbol => ({ symbol, price: 16.5, changePct: 1.54 })) });
  });
  async function request(scope, authorization = 'Bearer test-session', symbols = 'SCOM.KE', mode = 'quotes') {
    const result = {
      headers: {},
      status(code) { this.statusCode = code; return this; },
      setHeader(key, value) { this.headers[key] = value; },
      end(value) { this.body = JSON.parse(value); }
    };
    await handler({
      method: 'GET', query: { scope, mode, symbols }, headers: { authorization }
    }, result);
    return result;
  }
  assert.equal((await request(undefined)).statusCode, 403);
  assert.equal((await request('admin-preview', '')).statusCode, 401);
  assert.equal((await request('admin-preview')).statusCode, 403);
  assert.equal(providerCalls, 0);
  administrator = true;
  const approved = await request('admin-preview');
  assert.equal(approved.statusCode, 200);
  assert.equal(approved.headers['Cache-Control'], 'private, no-store');
  assert.equal(approved.body.marketData.delayMinutes, 15);
  process.env.VERCEL_ENV = 'production';
  assert.equal((await request('admin-preview')).statusCode, 403);
  assert.equal(providerCalls, 1);
  process.env.VERCEL_ENV = 'preview';
  receivedBatches = [];
  const symbols = [...Array.from({ length: 10 }, (_, index) => 'TEST' + index + '.KE'), 'FAIL.KE'];
  const partial = await request('admin-preview', 'Bearer test-session', symbols.join(','));
  assert.equal(partial.statusCode, 200);
  assert.equal(partial.body.data.length, 10);
  assert.equal(partial.body.marketData.partial, true);
  assert.deepEqual(receivedBatches, [symbols.slice(0, 10), ['FAIL.KE']]);
  process.env.MYSTOCKS_PUBLIC_DISPLAY_APPROVED = 'true';
  assert.equal((await request(undefined, '', '', 'bonds')).statusCode, 403);
  const bonds = await request('admin-preview', 'Bearer test-session', '', 'bonds');
  assert.equal(bonds.statusCode, 200);
  assert.equal(bonds.body.marketData.delayMinutes, null);
  assert.equal(bonds.body.data[0].bondPricing.price, 96.25);
});
