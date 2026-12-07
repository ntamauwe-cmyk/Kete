const PAPER_API = 'https://paper-api.alpaca.markets/v2';

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');

  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'Method not allowed' });
  }

  const key = process.env.ALPACA_PAPER_KEY_ID;
  const secret = process.env.ALPACA_PAPER_SECRET_KEY;
  if (!key || !secret) {
    return response.status(503).json({ connected: false, reason: 'not_configured' });
  }

  try {
    const upstream = await fetch(`${PAPER_API}/account`, {
      headers: {
        'APCA-API-KEY-ID': key,
        'APCA-API-SECRET-KEY': secret,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!upstream.ok) {
      return response.status(502).json({ connected: false, reason: 'provider_rejected_credentials' });
    }

    const account = await upstream.json();
    return response.status(200).json({
      connected: true,
      environment: 'paper',
      accountStatus: account.status,
      currency: account.currency,
    });
  } catch {
    return response.status(502).json({ connected: false, reason: 'provider_unavailable' });
  }
}
