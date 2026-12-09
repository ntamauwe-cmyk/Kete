import assert from 'node:assert/strict';
import test from 'node:test';
import { hasSecondFactorAssurance, requiresSecondFactor } from '../mfa-session.js';

const accessToken = aal => `header.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.signature`;

test('accounts with a verified authenticator need a verified MFA session', () => {
  const user = { factors: [{ factor_type: 'totp', status: 'verified' }] };
  assert.equal(requiresSecondFactor(user, accessToken('aal1')), true);
  assert.equal(requiresSecondFactor(user, accessToken('aal2')), false);
  assert.equal(requiresSecondFactor(user, 'invalid'), true);
  assert.equal(hasSecondFactorAssurance(accessToken('aal2')), true);
  assert.equal(hasSecondFactorAssurance('invalid'), false);
  assert.equal(requiresSecondFactor({ factors: [{ factor_type: 'totp', status: 'unverified' }] }, accessToken('aal1')), false);
  assert.equal(requiresSecondFactor(undefined, accessToken('aal1')), false);
});
