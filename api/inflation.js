import { cpiIndicator, cpiSourceName, currencyCountries, parseWorldBankCpi } from '../inflation-data.js';

function send(res, status, body, cache = 'no-store') {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

export default async function handler(req, res, fetchImpl = fetch) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET for inflation data.' });
  const currency = String(req.query?.currency ?? '').toUpperCase();
  if (!Object.hasOwn(currencyCountries, currency)) return send(res, 400, { error: 'Choose NGN, GHS, KES, ZAR or USD.' });
  const [country, countryName] = currencyCountries[currency];
  const thisYear = new Date().getUTCFullYear();
  const url = `https://api.worldbank.org/v2/country/${country}/indicator/${cpiIndicator}?format=json&date=2000:${thisYear}&per_page=100`;
  const load = async () => {
    const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw new Error('unavailable');
    const text = await response.text();
    if (text.length > 64000) throw new Error('size');
    const series = parseWorldBankCpi(JSON.parse(text), country);
    if (series.points.at(-1).year > thisYear) throw new Error('future year');
    return series;
  };
  try {
    // The World Bank API occasionally fails briefly; one retry avoids showing investors a transient error.
    const series = await load().catch(load);
    return send(res, 200, { currency, countryName, source: cpiSourceName, sourceUrl: `https://data.worldbank.org/indicator/${cpiIndicator}?locations=${country.slice(0, 2)}`, ...series },
      'public, s-maxage=86400, stale-while-revalidate=3600');
  } catch {
    return send(res, 502, { error: `Official CPI figures for ${countryName} could not be loaded. Try again later.` });
  }
}
