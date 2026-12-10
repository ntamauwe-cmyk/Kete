// Shared device-verification helpers for the browser and the Vercel request handlers.

export const deviceSecretKey = 'kete.device.secret.v1';
export const deviceChallengeKey = 'kete.device.challenge.v1';
export const deviceChallengeLifetimeMs = 15 * 60 * 1000;
const secretPattern = /^[A-Za-z0-9_-]{43}$/;

export const deviceStatusMessages = {
  verified: 'This device is verified.',
  unverified: 'Verify this device from your email before placing orders or moving funds.',
  unregistered: 'Reload Kete on this device, then verify it from your email before placing orders.',
  revoked: 'This device was removed from your account. Sign in again and verify it to continue.',
  session_ended: 'This session has ended. Sign in again to continue.',
  held: 'Orders and funding are paused while Kete reviews unusual activity on your account. Your investments and records are unaffected. Contact Kete support to complete the review.',
  signed_out: 'Sign in to continue.'
};

export function createDeviceSecret(random = bytes => crypto.getRandomValues(new Uint8Array(bytes))) {
  const raw = random(32);
  let binary = '';
  for (const byte of raw) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deviceSecret(storage, create = createDeviceSecret) {
  const stored = storage.getItem(deviceSecretKey);
  if (stored && secretPattern.test(stored)) return stored;
  const secret = create();
  storage.setItem(deviceSecretKey, secret);
  return secret;
}

export function replaceDeviceSecret(storage, create = createDeviceSecret) {
  storage.removeItem(deviceSecretKey);
  return deviceSecret(storage, create);
}

export function deviceLabel(userAgent = '') {
  const browser = /Edg\//.test(userAgent) ? 'Edge'
    : /OPR\//.test(userAgent) ? 'Opera'
    : /Firefox\//.test(userAgent) ? 'Firefox'
    : /SamsungBrowser\//.test(userAgent) ? 'Samsung Internet'
    : /Chrome\//.test(userAgent) ? 'Chrome'
    : /Safari\//.test(userAgent) ? 'Safari' : 'Browser';
  const system = /iPhone/.test(userAgent) ? 'iPhone'
    : /iPad/.test(userAgent) ? 'iPad'
    : /Android/.test(userAgent) ? 'Android'
    : /Windows/.test(userAgent) ? 'Windows'
    : /Mac OS X|Macintosh/.test(userAgent) ? 'macOS'
    : /CrOS/.test(userAgent) ? 'ChromeOS'
    : /Linux/.test(userAgent) ? 'Linux' : '';
  return system ? `${browser} on ${system}` : browser;
}

export function tokenClaims(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(part.length + (4 - part.length % 4) % 4, '=')));
  } catch {
    return null;
  }
}

// An emailed sign-in link returns its session in the URL fragment with type=magiclink.
export function readDeviceCallback(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('type') !== 'magiclink') return null;
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (params.has('error') || !accessToken || !refreshToken) return { status: 'invalid' };
  return {
    status: 'check', accessToken, refreshToken,
    expiresIn: Number(params.get('expires_in')) || 3600,
    expiresAt: Number(params.get('expires_at')) || 0
  };
}

export function saveDeviceChallenge(storage, userId, now = Date.now()) {
  storage.setItem(deviceChallengeKey, JSON.stringify({ userId, requestedAt: now }));
}

// The link only verifies the browser that asked for it, for the same account, within the time limit.
export function takeDeviceChallenge(storage, userId, now = Date.now()) {
  let pending = null;
  try { pending = JSON.parse(storage.getItem(deviceChallengeKey) || 'null'); } catch { pending = null; }
  storage.removeItem(deviceChallengeKey);
  if (!pending || pending.userId !== userId || typeof pending.requestedAt !== 'number') return 'missing';
  if (now - pending.requestedAt > deviceChallengeLifetimeMs || pending.requestedAt > now + 60000) return 'expired';
  return 'valid';
}

export class DeviceVerificationError extends Error {
  constructor(status, message, code, deviceStatus) {
    super(message);
    this.status = status;
    this.code = code;
    this.deviceStatus = deviceStatus;
  }
}

// Server routes call this with the investor's own token. Any failure to confirm a verified device blocks the action.
export async function requireTrustedDevice(authorization, { authRoot, publishableKey, fetchImpl = fetch }) {
  let response;
  try {
    response = await fetchImpl(authRoot + '/rest/v1/rpc/kete_session_device_status', {
      method: 'POST',
      headers: { apikey: publishableKey, Authorization: authorization, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(6000)
    });
  } catch {
    throw new DeviceVerificationError(503, 'Kete could not confirm this device. Try again shortly.', 'DEVICE_CHECK_UNAVAILABLE');
  }
  if (!response.ok) {
    throw new DeviceVerificationError(503, 'Kete could not confirm this device. Try again shortly.', 'DEVICE_CHECK_UNAVAILABLE');
  }
  const result = await response.json().catch(() => null);
  const status = typeof result?.status === 'string' ? result.status : 'unregistered';
  if (status === 'verified') return result.device_id;
  if (status === 'held') throw new DeviceVerificationError(403, deviceStatusMessages.held, 'ACCOUNT_REVIEW_HOLD', status);
  throw new DeviceVerificationError(403, deviceStatusMessages[status] || deviceStatusMessages.unregistered, 'DEVICE_VERIFICATION_REQUIRED', status);
}

// Best effort: tells the activity log that an order was refused on an unverified device. Never blocks the reply.
export async function reportBlockedOrder(authorization, route, { authRoot, publishableKey, fetchImpl = fetch }) {
  try {
    await fetchImpl(authRoot + '/rest/v1/rpc/kete_record_security_event', {
      method: 'POST',
      headers: { apikey: publishableKey, Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'order_blocked_unverified_device', detail: { route } }),
      signal: AbortSignal.timeout(3000)
    });
  } catch {
    // The refusal stands whether or not the report is stored.
  }
}
