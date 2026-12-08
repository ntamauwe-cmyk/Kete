import { requireAdmin, RequestError } from './mystocks-sandbox.js';

const paper = 'https://paper-api.alpaca.markets/v2';
const data = 'https://data.alpaca.markets/v2';
const defaultSymbols = ['AAPL', 'MSFT', 'NVDA', 'SPY', 'VOO', 'QQQ'];
let directory;

async function get(url, headers) {
  const res = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new RequestError(502, 'Alpaca denied this paper data request. Check the paper key and IEX entitlement.');
    if (res.status === 429) throw new RequestError(429, 'Alpaca is rate limiting requests. Try again shortly.');
    throw new RequestError(502, 'Alpaca returned an error. Try again shortly.');
  }
  return res.json();
}

async function getDirectory(headers) {
  if (directory?.expires > Date.now()) return directory.rows;
  const rows = await get(paper + '/assets?status=active&asset_class=us_equity', headers);
  if (!Array.isArray(rows)) throw new RequestError(502, 'Alpaca returned an unreadable instrument list.');
  directory = { rows, expires: Date.now() + 300000 };
  return rows;
}

function resultsFor(rows, query) {
  if (!query) return defaultSymbols.map(symbol => rows.find(row => row.symbol === symbol)).filter(Boolean);
  const term = query.toUpperCase();
  return rows.filter(row => row.symbol === term || row.symbol?.startsWith(term) || row.name?.toUpperCase().includes(term))
    .sort((a, b) => Number(b.symbol === term) - Number(a.symbol === term) || a.symbol.localeCompare(b.symbol))
    .slice(0, 10);
}

function format(row, snapshots) {
  const quote = snapshots[row.symbol];
  const price = quote?.latestTrade?.p ?? quote?.dailyBar?.c;
  const previous = quote?.prevDailyBar?.c;
  return {
    symbol: row.symbol, name: row.name, exchange: row.exchange, currency: 'USD',
    price: Number.isFinite(price) ? price : null,
    changePct: Number.isFinite(price) && Number.isFinite(previous) && previous > 0 ? ((price - previous) / previous) * 100 : null,
    asOf: quote?.latestTrade?.t ?? quote?.dailyBar?.t ?? null
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const key = process.env.ALPACA_PAPER_KEY_ID;
  const secret = process.env.ALPACA_PAPER_SECRET_KEY;
  const owner = process.env.ALPACA_PAPER_OWNER_USER_ID;
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !key || !secret || !owner) {
    return res.status(503).json({ error: 'Alpaca paper data is awaiting configuration on this Preview branch.' });
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET to search Alpaca paper data.' });
  try {
    if (await requireAdmin(req) !== owner) return res.status(403).json({ error: 'This paper account belongs to another Kete user.' });
    const headers = { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, Accept: 'application/json' };
    const search = typeof req.query?.search === 'string' ? req.query.search.trim().slice(0, 80) : '';
    const instruments = resultsFor(await getDirectory(headers), search);
    if (!instruments.length) return res.status(200).json({ instruments: [] });
    const query = new URLSearchParams({ symbols: instruments.map(row => row.symbol).join(','), feed: 'iex' });
    const snapshots = await get(data + '/stocks/snapshots?' + query, headers);
    return res.status(200).json({ instruments: instruments.map(row => format(row, snapshots)), feed: 'IEX' });
  } catch (error) {
    return res.status(error instanceof RequestError ? error.status : 502).json({
      error: error instanceof RequestError ? error.message : 'Alpaca paper data is temporarily unavailable.'
    });
  }
}
