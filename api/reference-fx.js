import { parseEcbRates, referenceAgeDays } from '../reference-fx.js';

const source = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

function send(res, status, body, cache = 'no-store') {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Use GET for reference rates.' });
  try {
    const response = await fetch(source, {
      headers: { Accept: 'application/xml, text/xml' },
      redirect: 'error',
      signal: AbortSignal.timeout(6500)
    });
    if (!response.ok) throw new Error('ECB reference rates are unavailable.');
    const text = await response.text();
    if (text.length > 32000) throw new Error('Unexpected ECB data size.');
    const snapshot = parseEcbRates(text);
    if (referenceAgeDays(snapshot.date) < 0) throw new Error('Unexpected ECB publication date.');
    return send(res, 200, snapshot, 'public, s-maxage=900, stale-while-revalidate=300');
  } catch {
    return send(res, 502, { error: 'The European Central Bank reference rates could not be loaded.' });
  }
}
