import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import broker from '../api/broker.js';
import { clearHealthCache } from '../api/_broker-health.js';
import { dojahEnvironment, identityDecision, issueReference, referenceBelongs } from '../api/_dojah.js';
import { identityMarkup } from '../invest-workspace.js';

const investor = '12345678-1234-4234-8234-123456789012';
const dojahKeys = { DOJAH_APP_ID: 'app1234567', DOJAH_SECRET_KEY: 'test_sk_0123456789abcdef', DOJAH_PUBLIC_KEY: 'test_pk_01234567', DOJAH_WIDGET_ID: 'widget12345' };
const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test', ...dojahKeys };

const passing = reference => ({
  reference_id: reference, status: true, verification_status: 'Completed', id_type: 'NIN',
  aml: { status: false }, data: { government_data: { status: true }, selfie: { status: true } }
});

test('Dojah runs in sandbox on the Preview and needs its own switch in Production', () => {
  assert.equal(dojahEnvironment(preview).mode, 'sandbox');
  assert.equal(dojahEnvironment(preview).root, 'https://sandbox.dojah.io');
  assert.equal(dojahEnvironment({ ...preview, DOJAH_WIDGET_ID: '' }).mode, 'off');
  assert.equal(dojahEnvironment({ ...dojahKeys, VERCEL_ENV: 'production' }).mode, 'off');
  assert.equal(dojahEnvironment({ ...dojahKeys, VERCEL_ENV: 'production', DOJAH_LIVE_ENABLED: 'true' }).root, 'https://api.dojah.io');
});

test('a check reference belongs to one investor and expires after a day', () => {
  const now = Date.now();
  const reference = issueReference(investor, dojahKeys.DOJAH_SECRET_KEY, now);
  assert.ok(reference.length >= 10);
  assert.equal(referenceBelongs(reference, investor, dojahKeys.DOJAH_SECRET_KEY, now), true);
  assert.equal(referenceBelongs(reference, '22222222-2222-4222-8222-222222222222', dojahKeys.DOJAH_SECRET_KEY, now), false);
  assert.equal(referenceBelongs(reference, investor, dojahKeys.DOJAH_SECRET_KEY, now + 25 * 3600000), false);
  assert.equal(referenceBelongs('DJ-31038041E0', investor, dojahKeys.DOJAH_SECRET_KEY, now), false);
});

test('only a completed check with government data, selfie and a clear AML screen counts as verified', () => {
  const ref = 'ketetestref';
  assert.equal(identityDecision(passing(ref), ref).state, 'verified');
  assert.deepEqual(identityDecision(passing(ref), ref).kyc, { status: 'VERIFIED', level: 'FULL', provider: 'dojah', reference: ref, idDocumentType: 'NATIONAL_ID' });
  assert.equal(identityDecision(null, ref).state, 'not-found');
  assert.equal(identityDecision(passing('someone-else'), ref).state, 'review');
  assert.equal(identityDecision({ ...passing(ref), verification_status: 'Ongoing' }, ref).state, 'pending');
  assert.equal(identityDecision({ ...passing(ref), verification_status: 'Abandoned' }, ref).state, 'incomplete');
  assert.equal(identityDecision({ ...passing(ref), verification_status: 'Failed' }, ref).state, 'failed');
  assert.equal(identityDecision({ ...passing(ref), data: { government_data: { status: true }, selfie: { status: false } } }, ref).state, 'failed');
  assert.equal(identityDecision({ ...passing(ref), aml: { status: true } }, ref).state, 'review', 'an AML match goes to a person');
  assert.equal(identityDecision({ ...passing(ref), aml: undefined }, ref).state, 'review', 'no AML result goes to a person');
});

function fake(t, record) {
  clearHealthCache();
  const state = { kyc: [], dojah: [] };
  t.mock.method(globalThis, 'fetch', async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method ?? 'GET';
    if (url.pathname === '/auth/v1/user') return Response.json({ id: investor, email: 'investor@example.com', email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/rpc/kete_session_device_status') return Response.json({ status: 'verified', device_id: 'device-one' });
    if (url.origin === 'https://sandbox.dojah.io') {
      assert.equal(options.headers.Authorization, dojahKeys.DOJAH_SECRET_KEY, 'raw secret key, not Bearer');
      assert.equal(options.headers.AppId, dojahKeys.DOJAH_APP_ID);
      state.dojah.push(url.searchParams.get('reference_id'));
      return record ? Response.json(record(url.searchParams.get('reference_id'))) : Response.json({ error: 'not found' }, { status: 404 });
    }
    const route = url.pathname.replace('/api/sandbox/v1/partner', '');
    if (route === '/users' && method === 'GET') return Response.json({ users: [{ subAccountId: 'usr_one', externalId: 'kete-' + investor, status: 'active', kycStatus: 'NONE' }] });
    if (route === '/users/usr_one/kyc') { state.kyc.push(JSON.parse(options.body)); return Response.json({ kycStatus: 'VERIFIED' }); }
    if (route === '/sla') return Response.json({ overallStatus: 'operational', services: [], activeIncidents: [], maintenance: [] });
    throw new Error('Unexpected request ' + method + ' ' + route);
  });
  return state;
}

async function call(body, env = preview) {
  const res = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
  await broker({ method: 'POST', headers: { authorization: 'Bearer test-token' }, body }, res, env);
  return res;
}

test('the investor gets a Dojah link for their own check, and MyStocks hears only about a passed check', async t => {
  const state = fake(t, passing);
  const settings = await call({ action: 'identity' });
  assert.equal(settings.code, 200);
  assert.ok(!JSON.stringify(settings.body).includes(dojahKeys.DOJAH_SECRET_KEY), 'the secret key never leaves the server');
  const link = new URL(settings.body.url);
  assert.equal(link.origin, 'https://identity.dojah.io');
  assert.deepEqual([link.searchParams.get('widget_id'), link.searchParams.get('reference_id')], [dojahKeys.DOJAH_WIDGET_ID, settings.body.reference]);
  assert.ok(!settings.body.url.includes('investor%40example.com') && !settings.body.url.includes('investor@'), 'no personal details in the link');
  const verified = await call({ action: 'verify-identity', reference: settings.body.reference });
  assert.deepEqual([verified.code, verified.body.state], [200, 'verified']);
  assert.deepEqual(state.kyc, [{ status: 'VERIFIED', level: 'FULL', provider: 'dojah', reference: settings.body.reference, idDocumentType: 'NATIONAL_ID' }]);
  const forged = await call({ action: 'verify-identity', reference: 'DJ-31038041E0' });
  assert.deepEqual([forged.code, forged.body.code], [400, 'BAD_REFERENCE']);
});

test('a failed or unfinished check tells the investor what to do and sends nothing to MyStocks', async t => {
  const state = fake(t, reference => ({ ...passing(reference), verification_status: 'Failed', status: false }));
  const reference = issueReference(investor, dojahKeys.DOJAH_SECRET_KEY);
  const failed = await call({ action: 'verify-identity', reference });
  assert.deepEqual([failed.code, failed.body.state], [200, 'failed']);
  assert.match(failed.body.message, /BVN or NIN/);
  assert.equal(state.kyc.length, 0);
  t.mock.restoreAll();
  const none = fake(t, null);
  assert.equal((await call({ action: 'verify-identity', reference })).body.state, 'not-found');
  assert.equal(none.kyc.length, 0);
  t.mock.restoreAll();
  fake(t, passing);
  const { DOJAH_APP_ID, ...withoutDojah } = preview;
  const off = await call({ action: 'identity' }, withoutDojah);
  assert.deepEqual([off.code, off.body.code], [503, 'IDENTITY_OFF']);
});

test('the Invest page offers the check in a Dojah tab and keeps Kete free of outside scripts', () => {
  assert.match(identityMarkup(), /Verify my identity/);
  assert.match(identityMarkup(), /new tab on Dojah's site/);
  assert.ok(!readFileSync(new URL('../invest-workspace.js', import.meta.url), 'utf8').includes('widget.dojah.io'));
  assert.equal(identityDecision({ ...passing('other'), metadata: { kete_reference: 'ketetestref' } }, 'ketetestref').state, 'verified', 'matched by the reference Dojah echoes back');
});
