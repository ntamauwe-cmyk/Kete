import { requireAdmin, RequestError } from './mystocks-sandbox.js';
import {
  annualBalanceSheet, annualCashFlow, annualDebtToEquity, annualIncomeStatement, annualProfit, annualReturnOnEquity,
  annualRevenue, findSecIssuers, normalizeCik
} from '../sec-financials.js';

const cache = new Map();
const directoryUrl = 'https://www.sec.gov/files/company_tickers_exchange.json';

function readEdgar(url, ttl, userAgent) {
  const now = Date.now();
  const entry = cache.get(url);
  if (entry?.expires > now) return entry.request;
  const request = fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': userAgent }, redirect: 'error', signal: AbortSignal.timeout(10000)
  }).then(response => {
    if (response.status === 404) throw new RequestError(404, 'SEC EDGAR has no company facts for this issuer.');
    if (response.status === 429) throw new RequestError(503, 'SEC EDGAR is limiting requests. Try again shortly.');
    if (!response.ok) throw new RequestError(502, 'SEC EDGAR did not provide the requested records.');
    return response.json();
  }).catch(error => {
    if (cache.get(url)?.request === request) cache.delete(url);
    throw error;
  });
  if (cache.size >= 32 && !cache.has(url)) cache.delete(cache.keys().next().value);
  cache.set(url, { request, expires: now + ttl });
  return request;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET for issuer research.' });
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets') {
    return res.status(403).json({ error: 'SEC issuer research is available in the administrator preview.' });
  }
  try {
    await requireAdmin(req);
    const userAgent = process.env.SEC_EDGAR_USER_AGENT?.trim();
    if (!userAgent) throw new RequestError(503, 'The SEC research contact needs approval before this connection can be activated.');
    const { q, cik } = req.query ?? {};
    if (typeof q === 'string' && q.trim() && q.length <= 80 && cik === undefined) {
      const directory = await readEdgar(directoryUrl, 86400000, userAgent);
      return res.status(200).json({ issuers: findSecIssuers(directory, q) });
    }
    const id = typeof cik === 'string' ? normalizeCik(cik) : null;
    if (!id || q !== undefined) throw new RequestError(400, 'Choose an issuer from SEC company search.');
    const company = await readEdgar(`https://data.sec.gov/api/xbrl/companyfacts/CIK${id}.json`, 900000, userAgent);
    if (normalizeCik(company?.cik) !== id) throw new RequestError(502, 'SEC EDGAR returned a different issuer.');
    return res.status(200).json({
      cik: id, name: company.entityName, revenue: annualRevenue(company), profit: annualProfit(company),
      incomeStatement: annualIncomeStatement(company), balanceSheet: annualBalanceSheet(company), cashFlow: annualCashFlow(company),
      returnOnEquity: annualReturnOnEquity(company), debtToEquity: annualDebtToEquity(company)
    });
  } catch (error) {
    return res.status(error instanceof RequestError ? error.status : 502).json({
      error: error instanceof RequestError ? error.message : 'SEC issuer research is temporarily unavailable.'
    });
  }
}
