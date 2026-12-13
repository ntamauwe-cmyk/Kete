// Account deletion. Investors delete their own Kete account from Account security.
// Safety: signed in on a verified device, signed in within the last 15 minutes, and the word DELETE typed.
// Kete never holds investment money, so deleting Kete does not close a MyStocks account.
import { RequestError, authRoot, publishableKey, requireSignedIn } from './mystocks-sandbox.js';
import { DeviceVerificationError, requireTrustedDevice } from '../device-security.js';
import { serviceDb, ServiceUnavailable } from './_service-db.js';

export const recentSignInSeconds = 15 * 60;

const reply = (res, status, value) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(value));
};

// Seconds since the newest sign-in method recorded in the access token (password, email code, passkey...).
export function signInAge(token, now = Date.now()) {
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    const times = (Array.isArray(claims.amr) ? claims.amr : []).map(entry => Number(entry?.timestamp)).filter(Number.isFinite);
    if (!times.length) return Infinity;
    return now / 1000 - Math.max(...times);
  } catch {
    return Infinity;
  }
}

export default async function handler(req, res, env = process.env, fetchImpl = fetch) {
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST.' });
  const db = serviceDb(env, fetchImpl);
  if (!db) return reply(res, 503, { error: 'Account deletion is temporarily unavailable. Email accounts@ketecapital.com.' });
  try {
    const { user } = await requireSignedIn(req);
    if (req.body?.action !== 'delete') throw new RequestError(400, 'Unknown account action.');
    if (String(req.body?.confirm ?? '').trim() !== 'DELETE') throw new RequestError(400, 'Type DELETE to confirm.');
    try {
      await requireTrustedDevice(req.headers.authorization, { authRoot, publishableKey, fetchImpl });
    } catch (error) {
      if (!(error instanceof DeviceVerificationError)) throw error;
      throw new RequestError(error.status, 'Verify this device in Account security before deleting your account.', error.code);
    }
    if (signInAge(req.headers.authorization.slice(7)) > recentSignInSeconds) {
      throw new RequestError(403, 'For your safety, sign out, sign in again, then delete your account within 15 minutes.', 'RECENT_SIGN_IN_REQUIRED');
    }
    const admins = await db.select('kete_admins', 'select=user_id');
    if (admins.some(row => row.user_id === user.id) && admins.length < 2) {
      throw new RequestError(409, 'You are Kete\u2019s only administrator. Add another administrator before deleting this account.', 'LAST_ADMIN');
    }
    const [subscription] = await db.select('kete_subscriptions', 'user_id=eq.' + user.id + '&select=status');
    if (['active', 'attention'].includes(subscription?.status)) {
      throw new RequestError(409, 'Cancel Kete Plus first so you are not charged again, then delete your account.', 'PLUS_ACTIVE');
    }
    await db.deleteUser(user.id);
    return reply(res, 200, { deleted: true });
  } catch (error) {
    if (error instanceof RequestError) return reply(res, error.status, { error: error.message, code: error.code });
    if (error instanceof ServiceUnavailable) return reply(res, 503, { error: error.message });
    return reply(res, 502, { error: 'Your account could not be deleted. Try again, or email accounts@ketecapital.com.' });
  }
}
