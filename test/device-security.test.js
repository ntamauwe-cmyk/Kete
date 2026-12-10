import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDeviceSecret, deviceChallengeKey, deviceLabel, deviceSecret, deviceSecretKey, readDeviceCallback,
  replaceDeviceSecret, reportBlockedOrder, requireTrustedDevice, saveDeviceChallenge, takeDeviceChallenge, tokenClaims
} from '../device-security.js';
import handler from '../api/mystocks-sandbox.js';

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key), data };
}

test('device secrets are 256-bit, URL-safe, persistent per browser and replaceable after revocation', () => {
  const secret = createDeviceSecret(n => new Uint8Array(n).fill(255));
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(secret, '_'.repeat(42) + '8');
  const storage = memoryStorage();
  const first = deviceSecret(storage);
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(deviceSecret(storage), first);
  assert.notEqual(replaceDeviceSecret(storage), first);
  const tampered = memoryStorage({ [deviceSecretKey]: 'not a secret' });
  assert.match(deviceSecret(tampered), /^[A-Za-z0-9_-]{43}$/);
});

test('device labels name the browser and operating system without storing the full user agent', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'), 'Chrome on Windows');
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari on iPhone');
  assert.equal(deviceLabel('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0'), 'Edge on Windows');
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'), 'Chrome on Android');
  assert.equal(deviceLabel(''), 'Browser');
});

test('only a complete emailed sign-in callback is treated as a device verification', () => {
  assert.equal(readDeviceCallback('#access_token=a&type=signup'), null);
  assert.deepEqual(readDeviceCallback('#error=access_denied&type=magiclink'), { status: 'invalid' });
  assert.deepEqual(readDeviceCallback('#access_token=a&type=magiclink'), { status: 'invalid' });
  const callback = readDeviceCallback('#access_token=a&refresh_token=r&expires_in=3600&expires_at=99&type=magiclink');
  assert.deepEqual(callback, { status: 'check', accessToken: 'a', refreshToken: 'r', expiresIn: 3600, expiresAt: 99 });
});

test('a verification link works once, on the requesting browser, for the same account and within fifteen minutes', () => {
  const storage = memoryStorage();
  saveDeviceChallenge(storage, 'user-1', 1_000_000);
  assert.equal(takeDeviceChallenge(storage, 'user-1', 1_000_000 + 60_000), 'valid');
  assert.equal(storage.getItem(deviceChallengeKey), null);
  assert.equal(takeDeviceChallenge(storage, 'user-1', 1_000_000 + 60_000), 'missing');
  saveDeviceChallenge(storage, 'user-1', 1_000_000);
  assert.equal(takeDeviceChallenge(storage, 'user-2', 1_000_000), 'missing');
  saveDeviceChallenge(storage, 'user-1', 1_000_000);
  assert.equal(takeDeviceChallenge(storage, 'user-1', 1_000_000 + 16 * 60_000), 'expired');
  assert.equal(takeDeviceChallenge(memoryStorage({ [deviceChallengeKey]: '{bad' }), 'user-1'), 'missing');
});

test('token claims decode the session identifier and reject malformed tokens', () => {
  const payload = Buffer.from(JSON.stringify({ sub: 'u', session_id: 's' })).toString('base64url');
  assert.deepEqual(tokenClaims(`h.${payload}.sig`), { sub: 'u', session_id: 's' });
  assert.equal(tokenClaims('garbage'), null);
});

test('the server trusts only a verified device and fails closed when the check is unavailable', async () => {
  const options = status => ({ authRoot: 'https://example.test', publishableKey: 'pk', fetchImpl: async (url, init) => {
    assert.equal(url, 'https://example.test/rest/v1/rpc/kete_session_device_status');
    assert.equal(init.headers.Authorization, 'Bearer t');
    if (status instanceof Error) throw status;
    return typeof status === 'number' ? new Response('{}', { status }) : Response.json(status);
  } });
  assert.equal(await requireTrustedDevice('Bearer t', options({ status: 'verified', device_id: 'd1' })), 'd1');
  for (const status of ['unverified', 'revoked', 'unregistered', 'session_ended']) {
    await assert.rejects(requireTrustedDevice('Bearer t', options({ status })), { status: 403, code: 'DEVICE_VERIFICATION_REQUIRED' });
  }
  await assert.rejects(requireTrustedDevice('Bearer t', options({})), { status: 403 });
  await assert.rejects(requireTrustedDevice('Bearer t', options(404)), { status: 503, code: 'DEVICE_CHECK_UNAVAILABLE' });
  await assert.rejects(requireTrustedDevice('Bearer t', options(new Error('offline'))), { status: 503, code: 'DEVICE_CHECK_UNAVAILABLE' });
});

test('MyStocks virtual funding, account creation and order submission require a verified device; quotes do not', async t => {
  const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test' };
  const old = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [key, value] of Object.entries(old)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const owner = '12345678-1234-1234-1234-123456789012';
  const providerCalls = [];
  const reports = [];
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: owner, email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json([{ user_id: owner }]);
    if (url.pathname === '/rest/v1/rpc/kete_session_device_status') return Response.json({ status: 'unverified' });
    if (url.pathname === '/rest/v1/rpc/kete_record_security_event') {
      reports.push(JSON.parse(options.body));
      return new Response(null, { status: 204 });
    }
    providerCalls.push(url.pathname);
    if (url.pathname.endsWith('/users')) return Response.json({ accounts: [{ subAccountId: 'acct', externalId: 'kete-sandbox-' + owner, status: 'ACTIVE' }] });
    return Response.json({ quoteId: 'q', symbol: 'ABG.ZA', quoteExpiresAt: new Date(Date.now() + 60000).toISOString(), sufficientFunds: true, units: 1, totalCost: 20 });
  });
  async function call(body) {
    const result = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
    await handler({ method: 'POST', headers: { authorization: 'Bearer test-token' }, body }, result);
    return result;
  }
  for (const action of ['create', 'credit', 'submit']) {
    const result = await call({ action, confirmation: 'x' });
    assert.deepEqual([result.code, result.body.code], [403, 'DEVICE_VERIFICATION_REQUIRED']);
  }
  assert.deepEqual(providerCalls, []);
  assert.deepEqual(reports.map(r => [r.event_type, r.detail.route]), [
    ['order_blocked_unverified_device', 'mystocks_create'], ['order_blocked_unverified_device', 'mystocks_credit'], ['order_blocked_unverified_device', 'mystocks_submit']
  ]);
  const quote = await call({ action: 'quote', symbol: 'ABG.ZA', side: 'BUY', units: 1 });
  assert.equal(quote.code, 200);
});

test('a held account is refused with a review message, and blocked-order reports never change the refusal', async () => {
  const options = (status, reportFails = false) => {
    const calls = [];
    return { calls, authRoot: 'https://example.test', publishableKey: 'pk', fetchImpl: async (url, init) => {
      calls.push(url.split('/rpc/')[1]);
      if (url.endsWith('kete_record_security_event')) { if (reportFails) throw new Error('offline'); return new Response(null, { status: 204 }); }
      return Response.json(status);
    } };
  };
  const held = options({ status: 'held', device_status: 'verified' });
  await assert.rejects(requireTrustedDevice('Bearer t', held), error => error.code === 'ACCOUNT_REVIEW_HOLD' && error.status === 403 && /paused/.test(error.message));
  await reportBlockedOrder('Bearer t', 'alpaca_paper', options({}, true));
  const sent = options({});
  await reportBlockedOrder('Bearer t', 'alpaca_paper', sent);
  assert.deepEqual(sent.calls, ['kete_record_security_event']);
});
