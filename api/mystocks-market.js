import { requireAdmin, RequestError } from './mystocks-sandbox.js';
import { bondListings } from '../bond-prices.js';
import { declaredDividends } from '../market-calendar.js';

const API_ROOT = 'https://mystocks.africa/api/sandbox/v1/partner';
const ASSET_CLASSES = new Set(['STOCK', 'ETF', 'BOND', 'FUND']);

function send(res, status, payload, cache = 'no-store') {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(JSON.stringify(payload));
}

function readMarket(resource, params, key) {
  return fetch(`${API_ROOT}/${resource}?${params}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
}

async function readQuoteBatches(symbols, key) {
  const requests = [];
  for (let offset = 0; offset < symbols.length; offset += 10) {
    const params = new URLSearchParams({ symbols: symbols.slice(offset, offset + 10).join(',') });
    requests.push((async () => {
      const response = await readMarket('market/quotes', params, key);
      if (!response.ok) throw new Error('MyStocks quote batch unavailable');
      const body = await response.json();
      if (!Array.isArray(body.data)) throw new Error('MyStocks quote batch was unreadable');
      return body;
    })());
  }
  const settled = await Promise.allSettled(requests);
  const responses = settled.filter(item => item.status === 'fulfilled').map(item => item.value);
  if (!responses.length) throw new Error('MyStocks quote batches were unavailable');
  return {
    data: responses.flatMap(body => body.data),
    not_found: responses.flatMap(body => Array.isArray(body.not_found) ? body.not_found : []),
    partial: responses.length < settled.length
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' });
  const key = process.env.MYSTOCKS_SANDBOX_API_KEY;
  const privatePreview = req.query?.scope === 'admin-preview';
  const mode = String(req.query?.mode || 'assets');
  if (mode === 'dividends' && !privatePreview) {
    return send(res, 403, { error: 'The dividend calendar is available in Kete Preview.' });
  }
  if (privatePreview && (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets')) {
    return send(res, 403, { error: 'The administrator market workspace is available in Kete Preview.' });
  }
  if (!privatePreview && process.env.MYSTOCKS_PUBLIC_DISPLAY_APPROVED !== 'true') {
    return send(res, 403, { error: 'Public market-data display approval is required before quotes can be shown.' });
  }
  if (!privatePreview && mode === 'bonds' && process.env.MYSTOCKS_FIXED_INCOME_DISPLAY_APPROVED !== 'true') {
    return send(res, 403, { error: 'Fixed-income display approval is required before bond prices can be shown.' });
  }
  if (!key?.startsWith('sk_sandbox_')) return send(res, 503, { error: 'Sandbox market data is not configured for this deployment.' });

  const params = new URLSearchParams();
  let resource;
  let quoteSymbols;
  if (mode === 'assets') {
    resource = 'assets';
    const assetClass = String(req.query?.assetClass || '').toUpperCase();
    if (assetClass && !ASSET_CLASSES.has(assetClass)) return send(res, 400, { error: 'Unsupported asset class.' });
    if (assetClass) params.set('assetClass', assetClass);
    const search = String(req.query?.search || '').trim().slice(0, 80);
    if (search) params.set('search', search);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query?.limit, 10) || 50));
    params.set('limit', String(limit));
    const cursor = String(req.query?.cursor || '').slice(0, 500);
    if (cursor) params.set('cursor', cursor);
  } else if (mode === 'bonds') {
    resource = 'bonds';
  } else if (mode === 'dividends') {
    resource = 'dividends/calendar';
    params.set('status', 'DECLARED');
    params.set('all', 'true');
  } else if (mode === 'quotes') {
    const symbols = [...new Set(String(req.query?.symbols || '').split(',').map(value => value.trim()).filter(Boolean))];
    if (!symbols.length || symbols.length > 50 || symbols.some(symbol => !/^[A-Z0-9._:-]{1,32}$/i.test(symbol))) {
      return send(res, 400, { error: 'Provide between 1 and 50 valid instrument symbols.' });
    }
    quoteSymbols = symbols;
  } else if (mode === 'movers') {
    resource = 'market/movers';
    const exchange = String(req.query?.exchange || '').slice(0, 16);
    if (exchange) params.set('exchange', exchange);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query?.limit, 10) || 10));
    params.set('limit', String(limit));
  } else {
    return send(res, 400, { error: 'Unsupported market-data request.' });
  }

  try {
    if (privatePreview) await requireAdmin(req);
    let data;
    if (quoteSymbols) {
      data = await readQuoteBatches(quoteSymbols, key);
    } else {
      const response = await readMarket(resource, params, key);
      if (!response.ok) {
        const rateLimited = response.status === 429;
        return send(res, rateLimited ? 503 : 502, {
          error: rateLimited ? 'Market-data provider is rate limiting requests.' : 'Market data could not be loaded from MyStocks Africa.'
        });
      }
      data = await response.json();
      if (mode === 'bonds') {
        if (!Array.isArray(data.bonds)) throw new Error('MyStocks bonds were unreadable');
        data = { data: bondListings(data.bonds, String(req.query?.search || '').slice(0, 80)), hasMore: false };
      } else if (mode === 'dividends') {
        if (!Array.isArray(data.declarations)) throw new Error('MyStocks dividend calendar was unreadable');
        data = { data: declaredDividends(data.declarations) };
      }
    }
    res.setHeader('X-Kete-Data-Provider', 'MyStocks Africa');
    return send(res, 200, { ...data, marketData: {
      provider: 'MyStocks Africa', environment: 'sandbox', delayMinutes: ['bonds', 'dividends'].includes(mode) ? null : 15,
      attribution: 'Market data provided by MyStocks Africa', partial: data.partial === true
    } }, privatePreview || data.partial ? 'private, no-store' : 'public, s-maxage=60, stale-while-revalidate=60');
  } catch (error) {
    if (error instanceof RequestError) return send(res, error.status, { error: error.message });
    return send(res, 502, { error: 'MyStocks Africa market data is temporarily unavailable.' });
  }
}
