import { requireAdmin, RequestError } from './mystocks-sandbox.js';

const PAPER_API = 'https://paper-api.alpaca.markets/v2';

// Connection state of Kete's Alpaca paper account. Like the paper orders endpoint, it only
// runs on the configured Preview branch and only answers the account's owner, so nobody else
// can learn the account is live or use this route to spend the Alpaca request allowance.
export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const { ALPACA_PAPER_KEY_ID: key, ALPACA_PAPER_SECRET_KEY: secret, ALPACA_PAPER_OWNER_USER_ID: owner } = process.env;
  if (process.env.VERCEL_ENV !== 'preview' || process.env.VERCEL_GIT_COMMIT_REF !== 'kete-brand-assets' || !key || !secret || !owner) {
    return response.status(503).json({ connected: false, reason: 'not_configured' });
  }

  try {
    if (await requireAdmin(request) !== owner) throw new RequestError(403, 'This paper account belongs to another Kete user.', 'PAPER_OWNER_REQUIRED');
  } catch (error) {
    const status = error instanceof RequestError ? error.status : 401;
    return response.status(status).json({ error: error instanceof RequestError ? error.message : 'Sign in to continue.' });
  }

  try {
    const upstream = await fetch(`${PAPER_API}/account`, {
      headers: { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    if (!upstream.ok) return response.status(502).json({ connected: false, reason: 'provider_rejected_credentials' });
    const account = await upstream.json();
    return response.status(200).json({ connected: true, environment: 'paper', accountStatus: account.status, currency: account.currency });
  } catch {
    return response.status(502).json({ connected: false, reason: 'provider_unavailable' });
  }
}
