import assert from 'node:assert/strict';
import test from 'node:test';
import { confirmedSignupEmail, readSignupCallback } from '../registration-confirmation.js';

test('signup callbacks distinguish a returned token from an error or incomplete link', () => {
  assert.deepEqual(readSignupCallback('#type=signup&access_token=token&refresh_token=private-value'), {
    status: 'check', token: 'token'
  });
  assert.deepEqual(readSignupCallback('#type=signup&error=access_denied&error_code=otp_expired&access_token=ignored'), {
    status: 'invalid'
  });
  assert.deepEqual(readSignupCallback('#type=signup'), { status: 'invalid' });
  assert.equal(readSignupCallback('#type=recovery&access_token=recovery-token'), null);
  assert.equal(readSignupCallback('#confirm-email'), null);
});

test('the verified email is taken from Supabase and never from the return URL', async () => {
  const callback = readSignupCallback('#type=signup&access_token=token&email=spoofed@example.invalid');
  assert.equal(await confirmedSignupEmail(callback.token, async token => {
    assert.equal(token, 'token');
    return { email: 'confirmed@example.invalid', email_confirmed_at: '2026-12-08T12:00:00Z' };
  }), 'confirmed@example.invalid');
});

test('invalid sessions and unconfirmed users cannot report a successful confirmation', async () => {
  for (const user of [{}, { email: 'unconfirmed@example.invalid' }, null]) {
    await assert.rejects(confirmedSignupEmail('token', async () => user), /could not be verified/);
  }
  await assert.rejects(confirmedSignupEmail('token', async () => { throw new Error('Invalid session'); }), /Invalid session/);
});
