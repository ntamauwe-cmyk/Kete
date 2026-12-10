import test from 'node:test';
import assert from 'node:assert/strict';
import { canUsePasskeys, createPasskeyAuth, passkeySignInSession, withPasskeyAccount } from '../passkey-auth.js';

const origin = 'https://ketecapital.com';

test('the pinned Supabase client provides the passkey operations Kete uses', async () => {
  const auth = await createPasskeyAuth('https://example.invalid', 'test-public-key');
  assert.equal(typeof auth.signInWithPasskey, 'function');
  assert.equal(typeof auth.registerPasskey, 'function');
  assert.equal(typeof auth.passkey.list, 'function');
  assert.equal(typeof auth.passkey.delete, 'function');
});

test('passkeys require an explicit HTTPS origin and a supported browser', () => {
  const browser = { origin, secure: true, webAuthn: true };
  assert.equal(canUsePasskeys(origin, browser), true);
  assert.equal(canUsePasskeys('', browser), false);
  assert.equal(canUsePasskeys(origin, { ...browser, origin: 'https://kete.vercel.app' }), false);
  assert.equal(canUsePasskeys(origin, { ...browser, secure: false }), false);
  assert.equal(canUsePasskeys(origin, { ...browser, webAuthn: false }), false);
  assert.equal(canUsePasskeys('http://ketecapital.com', { ...browser, origin: 'http://ketecapital.com' }), false);
});

const session = {
  access_token: 'token',
  refresh_token: 'refresh',
  user: { id: 'investor-a', email_confirmed_at: '2026-12-01T12:00:00Z' }
};

test('passkey sign-in uses only the verified session returned by Supabase', async () => {
  assert.deepEqual(await passkeySignInSession({
    signInWithPasskey: async () => ({ data: { session } })
  }), session);
  await assert.rejects(passkeySignInSession({
    signInWithPasskey: async () => ({ data: { session: { user: session.user } } })
  }), /verified session/i);
  const providerError = new Error('cancelled');
  await assert.rejects(passkeySignInSession({
    signInWithPasskey: async () => ({ error: providerError })
  }), error => error === providerError);
});

test('passkey management authenticates the current account before mutating credentials', async () => {
  const auth = { setSession: async () => ({ data: { user: session.user } }) };
  let invoked = 0;
  const operation = async () => ++invoked;
  assert.equal(await withPasskeyAccount(auth, session, () => session, operation), 1);
  await assert.rejects(withPasskeyAccount(auth, session, () => null, operation), /sign in again/i);
  await assert.rejects(withPasskeyAccount({ setSession: async () => ({
    data: { user: { id: 'investor-b', email_confirmed_at: session.user.email_confirmed_at } }
  }) }, session, () => session, operation), /sign in again/i);
  assert.equal(invoked, 1);
});
