import { requireAdmin, RequestError } from './mystocks-sandbox.js';
import { paidCashYield } from '../dividend-yield.js';

const partnerRoot = 'https://mystocks.africa/api/sandbox/v1/partner';
const providerRoot = partnerRoot + '/companies';
const source = {
  source: 'MyStocks Africa (sandbox)',
  attribution: 'Market data provided by MyStocks Africa',
  sourceUrl: 'https://partners.mystocks.africa/partners/docs/company-intelligence'
};
const canonicalSymbol = /^[A-Z0-9][A-Z0-9._-]{0,29}\.[A-Z0-9]{2,8}$/;
const resultLimit = 12;
const searchPageLimit = 6;

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) || null : null;
}

function readSymbol(value) {
  if (typeof value !== 'string') return null;
  const symbol = value.trim().toUpperCase();
  return canonicalSymbol.test(symbol) ? symbol : null;
}

function profileIdentity(row) {
  const symbol = readSymbol(row?.symbol);
  const name = text(row?.name, 200);
  const exchange = text(row?.exchange, 24);
  if (!symbol || !name || !exchange) return null;
  const logo = typeof row.logoUrl === 'string' && /^https:\/\/mystocks\.africa\/logos\/[A-Za-z0-9._-]+\.svg$/.test(row.logoUrl) ? row.logoUrl : null;
  return { symbol, name, exchange, country: text(row.country, 100), sector: text(row.sector, 120), logoUrl: logo };
}

function readWebsite(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function companyNews(payload, symbol) {
  if (readSymbol(payload?.symbol) !== symbol || !Array.isArray(payload.items)) return null;
  const seen = new Set();
  const news = [];
  for (const row of payload.items) {
    const id = text(row?.id, 200);
    const title = text(row?.title, 240);
    const createdAt = Date.parse(row?.createdAt);
    if (!id || !title || !Number.isFinite(createdAt) || row.source !== 'MARKET_NEWS' || row.type !== 'NEWS') continue;
    if (seen.has(id)) continue;
    seen.add(id);
    news.push({ title, url: readWebsite(row.url), createdAt: new Date(createdAt).toISOString() });
    if (news.length === 8) break;
  }
  return news;
}

function providerClient(key) {
  const signal = AbortSignal.timeout(8500);
  return async (url, { profile = false } = {}) => {
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
        redirect: 'error',
        signal
      });
    } catch {
      throw new RequestError(502, 'MyStocks did not respond. Try again shortly.');
    }
    if (response.status === 429) throw new RequestError(429, 'MyStocks is limiting requests. Try again shortly.');
    if (profile && response.status === 404) throw new RequestError(404, 'MyStocks has no company profile for this listing.');
    if (!response.ok) throw new RequestError(502, 'MyStocks could not load company research.');
    return response.json().catch(() => null);
  };
}

function matchText(value) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ');
}

function matchRank(row, query) {
  const symbol = row.symbol.toLowerCase();
  if (symbol === query) return 1;
  if (symbol.startsWith(query + '.')) return 2;
  if (symbol.startsWith(query)) return 3;
  const name = matchText(row.name);
  if (name.startsWith(query)) return 4;
  return name.includes(query) || symbol.includes(query) ? 5 : 0;
}

async function searchCompanies(call, query) {
  const matches = new Map();
  const seenCursors = new Set();
  const normalizedQuery = matchText(query);
  const pages = normalizedQuery ? searchPageLimit : 1;
  let cursor = null;
  let searchComplete = false;
  for (let page = 0; page < pages; page += 1) {
    const url = new URL(providerRoot);
    url.searchParams.set('limit', String(normalizedQuery ? 200 : resultLimit));
    if (cursor) url.searchParams.set('cursor', cursor);
    const result = await call(url);
    if (!Array.isArray(result?.companies) || typeof result.hasMore !== 'boolean') {
      throw new RequestError(502, 'MyStocks returned an unreadable company catalogue.');
    }
    for (const item of result.companies) {
      const company = profileIdentity(item);
      if (!company || matches.has(company.symbol)) continue;
      const rank = normalizedQuery ? matchRank(company, normalizedQuery) : 1;
      if (rank) matches.set(company.symbol, { company, rank });
    }
    if (!result.hasMore) {
      searchComplete = true;
      break;
    }
    cursor = result.nextCursor;
    if (typeof cursor !== 'string' || !cursor.length || cursor.length > 2048 || seenCursors.has(cursor)) {
      throw new RequestError(502, 'MyStocks returned an unreadable company catalogue page.');
    }
    seenCursors.add(cursor);
  }
  const companies = [...matches.values()].sort((a, b) => a.rank - b.rank)
    .slice(0, resultLimit).map(({ company }) => company);
  return { ...source, companies, searchComplete, hasMore: !searchComplete || matches.size > resultLimit };
}

async function companyProfile(call, symbol) {
  const row = await call(`${providerRoot}/${encodeURIComponent(symbol)}`, { profile: true });
  const identity = profileIdentity(row);
  if (!identity || identity.symbol !== symbol) {
    throw new RequestError(502, 'MyStocks returned a company profile that does not match this listing.');
  }
  const company = {
    ...identity,
    description: text(row.description, 5000),
    website: readWebsite(row.website),
    management: []
  };
  // The company schema gives these ratios and amounts without currency or observation dates.
  const metrics = [
    { label: 'Market capitalization', value: row.marketCap, format: 'number' },
    { label: 'P/E', value: row.peRatio, format: 'multiple' }
  ].filter(metric => Number.isFinite(metric.value) && (metric.format !== 'number' || metric.value >= 0))
    .map(metric => ({ ...metric, unit: null, asOf: null }));
  const [dividends, quotes, news] = await Promise.all([
    call(`${partnerRoot}/dividends/${encodeURIComponent(symbol)}/history?limit=50`).catch(() => null),
    call(`${partnerRoot}/market/quotes?${new URLSearchParams({ symbols: symbol })}`).catch(() => null),
    call(`${providerRoot}/${encodeURIComponent(symbol)}/news?type=NEWS&limit=12`).catch(() => null)
  ]);
  const quote = Array.isArray(quotes?.data) ? quotes.data.find(item =>
    readSymbol(item?.symbol) === symbol && text(item.exchange, 24)?.toUpperCase() === identity.exchange.toUpperCase()) : null;
  const history = dividends?.history;
  const yieldData = Array.isArray(history) && history.length < 50 && dividends.count === history.length
    ? paidCashYield(quote, history) : null;
  if (yieldData) metrics.push({
    label: 'Trailing paid cash yield', value: yieldData.percent, format: 'number', unit: '%',
    asOf: yieldData.asOf,
    note: 'Paid cash distributions over 365 days divided by the dated quote. Includes any special payments in the provider records.'
  });
  return { ...source, company, metrics, financials: [], news: companyNews(news, symbol) };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Use GET to request MyStocks company research.' });
  }
  const key = process.env.MYSTOCKS_SANDBOX_API_KEY;
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !key?.startsWith('sk_sandbox_')) {
    return res.status(503).json({ error: 'MyStocks research is available on the configured Preview branch.' });
  }
  try {
    await requireAdmin(req);
    const { q, symbol } = req.query ?? {};
    if (symbol !== undefined && (q !== undefined || !readSymbol(symbol))) {
      throw new RequestError(400, 'Choose one canonical company listing, such as SCOM.KE.');
    }
    if (q !== undefined && (typeof q !== 'string' || q.length > 80)) {
      throw new RequestError(400, 'Enter a company name or ticker up to 80 characters.');
    }
    const call = providerClient(key);
    const result = symbol === undefined ? await searchCompanies(call, q?.trim() ?? '') : await companyProfile(call, readSymbol(symbol));
    return res.status(200).json(result);
  } catch (error) {
    return res.status(error instanceof RequestError ? error.status : 502).json({
      error: error instanceof RequestError ? error.message : 'MyStocks company research is temporarily unavailable.'
    });
  }
}
