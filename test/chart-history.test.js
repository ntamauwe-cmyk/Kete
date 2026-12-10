import assert from 'node:assert/strict';
import test from 'node:test';
import { chartWindow, visibleBarIndex } from '../chart-data.js';
import chartHistory from '../api/chart-history.js';

test('chart windows use market dates, calendar lookbacks and provider aggregations', () => {
  const now = new Date('2024-03-31T18:00:00Z');
  const expected = {
    '1D': ['5Min', '2024-03-31'],
    '1W': ['30Min', '2024-03-25'],
    '1M': ['1Day', '2024-02-29'],
    '3M': ['1Day', '2023-12-31'],
    '1Y': ['1Day', '2023-03-31'],
    '5Y': ['1Week', '2019-03-31']
  };
  for (const [period, [timeframe, start]] of Object.entries(expected)) {
    const window = chartWindow(period, now);
    assert.equal(window.timeframe, timeframe);
    assert.equal(window.start, start);
    assert.ok(window.historyStart < start);
    assert.equal(window.end, '2024-03-31T17:45:00.000Z');
  }
  assert.equal(chartWindow('1W', new Date('2024-03-25T02:00:00Z')).start, '2024-03-18');
});

test('one-day view uses the latest session with bars and weekly view excludes warmup', () => {
  const bars = [
    { time: '2024-03-29T19:55:00Z' },
    { time: '2024-04-01T13:30:00Z' },
    { time: '2024-04-01T13:35:00Z' }
  ];
  assert.equal(visibleBarIndex('1D', bars, '2024-04-02'), 1);
  assert.equal(visibleBarIndex('1W', bars, '2024-03-30'), 1);
  assert.equal(visibleBarIndex('1W', bars, '2024-04-02'), 3);
  assert.equal(visibleBarIndex('1D', [], '2024-04-02'), 0);
});

test('API checks configuration, authentication and input before fetching provider bars', async t => {
  const owner = '12345678-1234-1234-1234-123456789012';
  const otherAdmin = 'a2345678-1234-1234-1234-123456789012';
  const request = async (query, { method = 'GET', signedIn = true } = {}) => {
    const result = { headers: {} };
    const res = {
      setHeader(key, value) { result.headers[key] = value; },
      status(code) { result.status = code; return this; },
      json(body) { result.body = body; }
    };
    await chartHistory({ method, query, headers: signedIn ? { authorization: 'Bearer test' } : {} }, res);
    return result;
  };

  t.mock.method(Date, 'now', () => Date.parse('2024-04-02T19:00:00Z'));
  const testEnv = {
    // Test credentials are confined to this mocked process.
    VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets',
    ALPACA_PAPER_KEY_ID: 'test-key', ALPACA_PAPER_SECRET_KEY: 'test-secret', ALPACA_PAPER_OWNER_USER_ID: owner
  };
  const previousEnv = Object.entries(testEnv).map(([key]) => [key, process.env[key]]);
  t.after(() => {
    for (const [key, previous] of previousEnv) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
  });
  Object.assign(process.env, testEnv);
  let admin = owner;
  let feedStatus = 200;
  const providerRequests = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: admin, email_confirmed_at: '2024-01-01' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json([{ user_id: admin }]);
    assert.equal(url.origin, 'https://data.alpaca.markets');
    assert.equal(url.pathname, '/v2/stocks/BRK.B/bars');
    assert.equal(options.headers['APCA-API-KEY-ID'], 'test-key');
    assert.equal(options.redirect, 'error');
    assert.equal(url.searchParams.get('feed'), 'iex');
    assert.equal(url.searchParams.get('adjustment'), 'split');
    providerRequests.push(url);
    if (feedStatus !== 200) return Response.json({ message: 'Provider private detail' }, { status: feedStatus });
    const next = url.searchParams.get('page_token');
    const t = next ? '2024-04-01T13:30:00Z' : '2024-03-25T13:30:00Z';
    return Response.json({ symbol: 'BRK.B', bars: [{ t, o: 99, h: 101, l: 98, c: 100, v: 55 }], next_page_token: next ? null : 'page-2' });
  });

  const query = { symbol: 'brk.b', period: '1W' };
  assert.equal((await request(query)).status, 503);
  process.env.VERCEL_ENV = 'preview';
  process.env.VERCEL_GIT_COMMIT_REF = 'another-branch';
  assert.equal((await request(query)).status, 503);
  process.env.VERCEL_GIT_COMMIT_REF = 'kete-brand-assets';
  assert.equal((await request(query, { method: 'POST' })).status, 405);
  assert.equal((await request(query, { signedIn: false })).status, 401);
  admin = otherAdmin;
  assert.equal((await request(query)).status, 403);
  admin = owner;
  assert.equal((await request({ ...query, symbol: '../foo' })).status, 400);
  assert.equal((await request({ ...query, period: ['1W', '5Y'] })).status, 400);
  assert.equal(providerRequests.length, 0);

  const result = await request(query);
  assert.equal(result.status, 200);
  assert.equal(result.headers['Cache-Control'], 'private, no-store');
  assert.equal(result.body.symbol, 'BRK.B');
  assert.equal(result.body.feed, 'IEX');
  assert.equal(result.body.visibleIndex, 1);
  assert.deepEqual(result.body.bars[1], { time: '2024-04-01T13:30:00Z', open: 99, high: 101, low: 98, close: 100, volume: 55 });
  assert.equal(providerRequests.length, 2);
  assert.equal(providerRequests[1].searchParams.get('page_token'), 'page-2');

  feedStatus = 429;
  const limited = await request(query);
  assert.equal(limited.status, 429);
  assert.doesNotMatch(limited.body.error, /Provider private detail/);
});
