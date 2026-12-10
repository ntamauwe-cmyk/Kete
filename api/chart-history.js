import { chartPeriods, chartWindow, visibleBarIndex } from '../chart-data.js';
import { requireAdmin, RequestError } from './mystocks-sandbox.js';
import { myStocksChartHistory, myStocksChartRange, myStocksRequestWindows } from '../mystocks-chart-data.js';

const dataRoot = 'https://data.alpaca.markets/v2/stocks/';
const instrumentSymbol = /^[A-Z0-9][A-Z0-9.-]{0,19}$/;
const qualifiedSymbol = /^[A-Z0-9][A-Z0-9._-]{0,29}\.[A-Z0-9]{2,8}$/;

async function africanBarsPage(symbol, range, key, signal) {
  const url = new URL(`https://mystocks.africa/api/sandbox/v1/partner/stocks/${encodeURIComponent(symbol)}/candles`);
  url.search = new URLSearchParams({ interval: range.interval, from: range.from, to: range.to, adjustment: 'raw' });
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    redirect: 'error', signal
  });
  if (response.status === 429) throw new RequestError(429, 'MyStocks is rate limiting requests. Try again shortly.');
  if (!response.ok) throw new RequestError(502, 'MyStocks could not load this chart. Try again shortly.');
  return response.json();
}

async function africanBars(symbol, period, key) {
  const range = myStocksChartRange(period);
  const windows = myStocksRequestWindows(range);
  const signal = AbortSignal.timeout(15000);
  const pages = [];
  for (let offset = 0; offset < windows.length; offset += 4) {
    const batch = await Promise.all(windows.slice(offset, offset + 4)
      .map(window => africanBarsPage(symbol, window, key, signal)));
    pages.push(...batch);
  }
  const latest = pages.at(-1);
  if (pages.some(page => page?.symbol !== symbol || page.currency !== latest?.currency || page.interval !== range.interval ||
      !Array.isArray(page.candles))) throw new RequestError(502, 'MyStocks returned inconsistent chart history.');
  return myStocksChartHistory({ ...latest, candles: pages.flatMap(page => page.candles) }, symbol, period, range);
}

async function getBars(symbol, range, headers) {
  const url = new URL(encodeURIComponent(symbol) + '/bars', dataRoot);
  url.search = new URLSearchParams({
    timeframe: range.timeframe, start: `${range.historyStart}T00:00:00Z`, end: range.end,
    feed: 'iex', adjustment: 'split', sort: 'asc', limit: '10000'
  });
  const signal = AbortSignal.timeout(8500);
  const bars = new Map();
  const pageTokens = new Set();
  for (let page = 0; page < 4; page++) {
    const response = await fetch(url, { headers, redirect: 'error', signal });
    if (response.status === 401 || response.status === 403) {
      throw new RequestError(502, 'Alpaca denied this history request. Check the paper account’s IEX access.');
    }
    if (response.status === 429) throw new RequestError(429, 'Alpaca is rate limiting requests. Try again shortly.');
    if (!response.ok) throw new RequestError(502, 'Alpaca could not load this chart. Try again shortly.');
    const data = await response.json();
    if (!data || data.symbol !== symbol || !(data.bars === null || Array.isArray(data.bars))) {
      throw new RequestError(502, 'Alpaca returned unreadable chart data.');
    }
    for (const row of data.bars ?? []) {
      const { t: time, o: open, h: high, l: low, c: close, v: volume } = row ?? {};
      const timestamp = typeof time === 'string' ? Date.parse(time) : NaN;
      if (!Number.isFinite(timestamp) || ![open, high, low, close, volume].every(Number.isFinite)) {
        throw new RequestError(502, 'Alpaca returned an unreadable price bar.');
      }
      bars.set(timestamp, { time, open, high, low, close, volume });
    }
    const next = data.next_page_token;
    if (next == null || next === '') {
      return [...bars].sort(([a], [b]) => a - b).map(([, bar]) => bar);
    }
    if (typeof next !== 'string' || pageTokens.has(next)) break;
    pageTokens.add(next);
    url.searchParams.set('page_token', next);
  }
  throw new RequestError(502, 'Alpaca did not return the full chart history. Try again shortly.');
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const key = process.env.ALPACA_PAPER_KEY_ID;
  const secret = process.env.ALPACA_PAPER_SECRET_KEY;
  const owner = process.env.ALPACA_PAPER_OWNER_USER_ID;
  const african = req.query?.source === 'mystocks';
  const myStocksKey = process.env.MYSTOCKS_SANDBOX_API_KEY;
  const configured = african ? myStocksKey?.startsWith('sk_sandbox_') : key && secret && owner;
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !configured) {
    return res.status(503).json({ error: 'The selected price history is awaiting configuration on this Preview branch.' });
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET to request price history.' });
  }
  try {
    const user = await requireAdmin(req);
    if (!african && user !== owner) return res.status(403).json({ error: 'This paper account belongs to another Kete user.' });
    const symbol = typeof req.query?.symbol === 'string' ? req.query.symbol.trim().toUpperCase() : '';
    const period = req.query?.period;
    if (!(african ? qualifiedSymbol : instrumentSymbol).test(symbol)) {
      return res.status(400).json({ error: african ? 'Choose an exchange-qualified African stock.' : 'Choose a valid US stock or ETF ticker.' });
    }
    if (typeof period !== 'string' || !Object.hasOwn(chartPeriods, period)) {
      return res.status(400).json({ error: 'Choose a supported chart period.' });
    }
    if (african) return res.status(200).json(await africanBars(symbol, period, myStocksKey));
    const range = chartWindow(period);
    const headers = { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, Accept: 'application/json' };
    const bars = await getBars(symbol, range, headers);
    return res.status(200).json({
      symbol, period, timeframe: range.timeframe, currency: 'USD', feed: 'IEX',
      start: range.start, end: range.end, visibleIndex: visibleBarIndex(period, bars, range.start), bars
    });
  } catch (error) {
    return res.status(error instanceof RequestError ? error.status : 502).json({
      error: error instanceof RequestError ? error.message : 'Price history is temporarily unavailable.'
    });
  }
}
