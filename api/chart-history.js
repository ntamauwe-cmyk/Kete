import { chartPeriods, chartWindow, visibleBarIndex } from '../chart-data.js';
import { requireAdmin, RequestError } from './mystocks-sandbox.js';

const dataRoot = 'https://data.alpaca.markets/v2/stocks/';
const instrumentSymbol = /^[A-Z0-9][A-Z0-9.-]{0,19}$/;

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
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !key || !secret || !owner) {
    return res.status(503).json({ error: 'Alpaca paper history is awaiting configuration on this Preview branch.' });
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET to request Alpaca paper history.' });
  }
  try {
    if (await requireAdmin(req) !== owner) return res.status(403).json({ error: 'This paper account belongs to another Kete user.' });
    const symbol = typeof req.query?.symbol === 'string' ? req.query.symbol.trim().toUpperCase() : '';
    const period = req.query?.period;
    if (!instrumentSymbol.test(symbol)) return res.status(400).json({ error: 'Choose a valid US stock or ETF ticker.' });
    if (typeof period !== 'string' || !Object.hasOwn(chartPeriods, period)) {
      return res.status(400).json({ error: 'Choose a supported chart period.' });
    }
    const range = chartWindow(period);
    const headers = { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, Accept: 'application/json' };
    const bars = await getBars(symbol, range, headers);
    return res.status(200).json({
      symbol, period, timeframe: range.timeframe, currency: 'USD', feed: 'IEX',
      start: range.start, end: range.end, visibleIndex: visibleBarIndex(period, bars, range.start), bars
    });
  } catch (error) {
    return res.status(error instanceof RequestError ? error.status : 502).json({
      error: error instanceof RequestError ? error.message : 'Alpaca paper history is temporarily unavailable.'
    });
  }
}
