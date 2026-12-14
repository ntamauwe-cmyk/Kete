import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/mystocks-research.js';

const userId = '12345678-1234-1234-1234-123456789012';
const key = 'sk_sandbox_test';
const providerPath = '/api/sandbox/v1/partner/companies';

function withSandbox(t, provider, { admin = true } = {}) {
  const testEnv = {
    VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: key
  };
  const prior = Object.fromEntries(Object.keys(testEnv).map(name => [name, process.env[name]]));
  Object.assign(process.env, testEnv);
  t.after(() => {
    for (const [name, value] of Object.entries(prior)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: userId, email_confirmed_at: '2026-10-10' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json(admin ? [{ user_id: userId }] : []);
    assert.equal(url.origin, 'https://mystocks.africa');
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, `Bearer ${key}`);
    return provider(url);
  });
}

async function request(query, options = {}) {
  const result = { headers: {} };
  const res = {
    setHeader(name, value) { result.headers[name] = value; },
    status(status) { result.status = status; return this; },
    json(body) { result.body = body; }
  };
  await handler({
    method: options.method ?? 'GET', query,
    headers: options.unauthenticated ? {} : { authorization: 'Bearer test-session' }
  }, res);
  return result;
}

test('requires the designated sandbox Preview and an authenticated administrator', async t => {
  let providerCalls = 0;
  withSandbox(t, () => { providerCalls++; }, { admin: false });
  const query = { q: 'Safaricom' };
  assert.equal((await request(query, { unauthenticated: true })).status, 401);
  const denied = await request(query);
  assert.equal(denied.status, 403);
  assert.equal(denied.headers['Cache-Control'], 'private, no-store');
  assert.equal((await request(query, { method: 'POST' })).headers.Allow, 'GET');
  process.env.VERCEL_GIT_COMMIT_REF = 'another-branch';
  assert.equal((await request(query)).status, 503);
  process.env.VERCEL_GIT_COMMIT_REF = 'kete-brand-assets';
  process.env.VERCEL_ENV = 'production';
  assert.equal((await request(query)).status, 503);
  process.env.VERCEL_ENV = 'preview';
  process.env.MYSTOCKS_SANDBOX_API_KEY = 'pk_live_test';
  assert.equal((await request(query)).status, 503);
  assert.equal(providerCalls, 0);
});

test('catalogue search follows opaque provider cursors and preserves listings on distinct exchanges', async t => {
  const seen = [];
  withSandbox(t, url => {
    assert.equal(url.pathname, providerPath);
    const cursor = url.searchParams.get('cursor');
    seen.push(cursor);
    if (!cursor) return Response.json({ companies: [
      { symbol: 'EQUITY.KE', name: 'Equity Group', exchange: 'NSE', country: 'Kenya', logoUrl: 'https://example.com/img' },
      { symbol: 'SCOM.KE', name: 'Safaricom PLC', exchange: 'NSE', country: 'Kenya', description: 'Example description' }
    ], hasMore: true, nextCursor: 'opaque+=value' });
    return Response.json({ companies: [
      { symbol: 'SCOM.UG', name: 'Safaricom PLC', exchange: 'USE', country: 'Uganda' },
      { symbol: 'SCOM.KE', name: 'Safaricom PLC', exchange: 'NSE', country: 'Kenya' },
      { symbol: 'broken', name: 'Safaricom', exchange: 'NSE' }
    ], hasMore: false, nextCursor: null });
  });
  const result = await request({ q: ' safaricom ' });
  assert.equal(result.status, 200);
  assert.deepEqual(seen, [null, 'opaque+=value']);
  assert.equal(result.body.source, 'MyStocks Africa (sandbox)');
  assert.equal(result.body.searchComplete, true);
  assert.deepEqual(result.body.companies, [
    { symbol: 'SCOM.KE', name: 'Safaricom PLC', exchange: 'NSE', country: 'Kenya', sector: null, logoUrl: null },
    { symbol: 'SCOM.UG', name: 'Safaricom PLC', exchange: 'USE', country: 'Uganda', sector: null, logoUrl: null }
  ]);
  seen.length = 0;
  const initial = await request({ q: '' });
  assert.deepEqual(seen, [null]);
  assert.equal(initial.body.hasMore, true);
  assert.equal(initial.body.searchComplete, false);
});

test('bounds catalogue scans and does not claim a partial search is complete', async t => {
  let pages = 0;
  withSandbox(t, url => {
    pages += 1;
    assert.equal(url.searchParams.get('limit'), '200');
    return Response.json({ companies: [], hasMore: true, nextCursor: `page-${pages}` });
  });
  const result = await request({ q: 'Safaricom' });
  assert.equal(result.status, 200);
  assert.equal(pages, 6);
  assert.equal(result.body.searchComplete, false);
  assert.equal(result.body.hasMore, true);
  assert.deepEqual(result.body.companies, []);
});

test('company profile returns only documented fields and leaves valuation currency and dates unknown', async t => {
  const profile = {
    symbol: 'SCOM.KE', name: 'Safaricom PLC', exchange: 'NSE', country: 'Kenya', sector: 'Telecommunications',
    description: 'Example description', website: 'https://example.com/research', logoUrl: 'https://example.com/img',
    marketCap: 1000, peRatio: 0, currency: 'KES', asOf: '2026-11-13',
    revenue: 456, profit: 100, management: [{ name: 'Unspecified' }], income: { profit: 1 }, other: 'private'
  };
  withSandbox(t, url => {
    assert.equal(url.pathname, providerPath + '/SCOM.KE');
    return Response.json(profile);
  });
  const result = await request({ symbol: 'scom.ke' });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.company, {
    symbol: 'SCOM.KE', name: 'Safaricom PLC', exchange: 'NSE', country: 'Kenya', sector: 'Telecommunications', logoUrl: null,
    description: 'Example description', website: 'https://example.com/research', management: []
  });
  assert.deepEqual(result.body.metrics, [
    { label: 'Market capitalization', value: 1000, format: 'number', unit: null, asOf: null },
    { label: 'P/E', value: 0, format: 'multiple', unit: null, asOf: null }
  ]);
  assert.deepEqual(result.body.financials, []);
  profile.marketCap = null;
  profile.peRatio = '12';
  profile.website = 'javascript:alert(1)';
  const missing = await request({ symbol: 'SCOM.KE' });
  assert.deepEqual(missing.body.metrics, []);
  assert.equal(missing.body.company.website, null);
});

test('rejects ambiguous inputs, mismatched payloads and exposes no upstream error body', async t => {
  let response;
  withSandbox(t, () => response);
  assert.equal((await request({ symbol: '../../accounts' })).status, 400);
  assert.equal((await request({ symbol: 'SCOM.KE', q: '' })).status, 400);
  assert.equal((await request({ q: ['SCOM', 'Safaricom'] })).status, 400);
  assert.equal((await request({ symbol: 'SCOM' })).status, 400);
  response = Response.json({ symbol: 'SCOM.UG', name: 'Wrong listing', exchange: 'USE', country: 'Uganda' });
  assert.equal((await request({ symbol: 'SCOM.KE' })).status, 502);
  response = Response.json({ error: 'sensitive upstream text' }, { status: 404 });
  const missing = await request({ symbol: 'SCOM.KE' });
  assert.equal(missing.status, 404);
  assert.doesNotMatch(JSON.stringify(missing.body), /sensitive upstream text/);
  response = Response.json({ error: 'sensitive upstream text' }, { status: 429 });
  assert.equal((await request({ q: 'Safaricom' })).status, 429);
});

test('news requires the exact listing and provides a deduplicated list of dated news items', async t => {
  const item = { id: '1', source: 'MARKET_NEWS', type: 'NEWS', title: 'Company update',
    url: 'https://example.com/news', createdAt: '2026-12-08T08:00:00Z' };
  let newsSymbol = 'SCOM.KE';
  withSandbox(t, url => {
    if (url.pathname === providerPath + '/SCOM.KE') {
      return Response.json({ symbol: 'SCOM.KE', name: 'Safaricom', exchange: 'NSE' });
    }
    if (url.pathname === providerPath + '/SCOM.KE/news') {
      assert.equal(url.searchParams.get('type'), 'NEWS');
      return Response.json({ symbol: newsSymbol, items: [
        item, { ...item }, { ...item, id: '2', source: 'CORPORATE_ACTION' },
        { ...item, id: '3', url: 'javascript:alert(1)' }, { ...item, id: '4', createdAt: null }
      ] });
    }
    return Response.json({});
  });
  assert.deepEqual((await request({ symbol: 'SCOM.KE' })).body.news, [
    { title: 'Company update', url: 'https://example.com/news', createdAt: '2026-12-08T08:00:00.000Z' },
    { title: 'Company update', url: null, createdAt: '2026-12-08T08:00:00.000Z' }
  ]);
  newsSymbol = 'SCOM.UG';
  assert.equal((await request({ symbol: 'SCOM.KE' })).body.news, null);
});
