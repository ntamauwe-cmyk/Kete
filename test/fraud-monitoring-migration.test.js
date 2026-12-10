// Fraud rules, case queue, order hold and administrator review, run against both security migrations.
import assert from 'node:assert/strict';
import test from 'node:test';
import { supabaseDatabase } from './support/supabase-pglite.js';

const investor = '11111111-1111-4111-8111-111111111111';
const adminA = '22222222-2222-4222-8222-222222222222';
const adminB = '33333333-3333-4333-8333-333333333333';
const other = '44444444-4444-4444-8444-444444444444';
const S = n => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;
const secret = c => c.repeat(43);

test('fraud rules open deduplicated cases, hold orders on high severity and require independent review', { timeout: 120000 }, async () => {
  const { db, as, rpc } = await supabaseDatabase([
    '20261210125836_device_sessions_activity_log.sql', '20261210155613_fraud_monitoring.sql'
  ]);
  await db.exec(`insert into auth.users values ('${investor}', 'i@example.test'), ('${adminA}', 'a@example.test'),
    ('${adminB}', 'b@example.test'), ('${other}', 'o@example.test');
    insert into public.kete_admins values ('${adminA}'), ('${adminB}');
    insert into auth.sessions (id, user_id, ip) values
      ('${S(1)}', '${investor}', '198.51.100.7'), ('${S(2)}', '${investor}', '203.0.113.9'), ('${S(3)}', '${investor}', '192.0.2.44'),
      ('${S(4)}', '${investor}', '198.51.100.8'), ('${S(9)}', '${adminA}', null), ('${S(10)}', '${adminB}', null), ('${S(11)}', '${other}', null);`);
  const cases = async (uid = investor) => (await db.query(`select rule, severity, status, signals, jsonb_array_length(evidence) as evidence
    from public.kete_fraud_cases where user_id = $1 order by id`, [uid])).rows;
  const status = sid => rpc(investor, sid, 'password', 'select public.kete_session_device_status()');

  // Normal use: one device, one sign-in, a verified device. No case.
  await rpc(investor, S(1), 'password', 'select public.kete_register_session($1, $2)', [secret('A'), 'Chrome on Windows']);
  assert.equal((await rpc(investor, S(4), 'magiclink', 'select public.kete_verify_device($1, $2)', [secret('A'), 'x'])).status, 'verified');
  const signIn = (await db.query(`select detail from public.kete_security_events where event_type = 'sign_in' order by id limit 1`)).rows[0].detail;
  assert.equal(signIn.network, '198.51.100.0/24');
  await rpc(investor, S(1), 'password', `select public.kete_record_security_event('password_changed')`);
  assert.deepEqual(await cases(), []);
  assert.equal((await status(S(1))).status, 'verified');

  // Unusual activity: sign-ins from three networks within an hour open one medium case without a hold.
  await rpc(investor, S(2), 'password', 'select public.kete_register_session($1, $2)', [secret('B'), 'Safari on iPhone']);
  await rpc(investor, S(3), 'password', 'select public.kete_register_session($1, $2)', [secret('C'), 'Firefox on Linux']);
  assert.deepEqual((await cases()).map(c => [c.rule, c.severity]).sort(), [['network_spread', 'medium'], ['new_device_burst', 'medium']]);
  assert.equal((await status(S(1))).status, 'verified');

  // Identity abuse: repeated refused verifications open one case and further refusals add signals, not duplicates.
  for (let i = 0; i < 4; i++) await rpc(investor, S(2), 'password', 'select public.kete_verify_device($1, $2)', [secret('B'), 'x']);
  const abuse = (await cases()).find(c => c.rule === 'verification_abuse');
  assert.deepEqual([abuse.severity, abuse.status, abuse.signals, abuse.evidence], ['medium', 'open', 2, 2]);

  // A sensitive change proven by a recovery link does not open a case.
  await rpc(investor, S(2), [{ method: 'recovery', timestamp: Math.floor(Date.now() / 1000) }], `select public.kete_record_security_event('password_changed')`);
  assert.equal((await cases()).some(c => c.rule === 'sensitive_change_unverified'), false);
  // From an unverified device without email proof, it opens a high case and holds orders on every session.
  await rpc(investor, S(2), 'password', `select public.kete_record_security_event('authenticator_removed')`);
  assert.deepEqual((await cases()).find(c => c.rule === 'sensitive_change_unverified'), { rule: 'sensitive_change_unverified', severity: 'high', status: 'open', signals: 1, evidence: 1 });
  assert.deepEqual(await status(S(1)), { status: 'held', device_status: 'verified', device_id: (await status(S(1))).device_id });
  assert.equal((await status(S(2))).device_status, 'unverified');

  // Data boundaries: investors cannot read or change cases or call internal rule functions.
  assert.equal((await as(investor, S(1), 'password', 'select id from public.kete_fraud_cases')).length, 0);
  await assert.rejects(as(investor, S(1), 'password', `update public.kete_fraud_cases set status = 'dismissed'`), /permission denied/);
  await assert.rejects(as(investor, S(1), 'password', `select kete_private.open_fraud_case('${other}', 'network_spread', 'high', 1)`), /permission denied/);
  await assert.rejects(as(investor, S(1), 'password', `select public.kete_review_fraud_case(1, 'dismissed', 'mine')`), /Administrator access required/);
  await assert.rejects(as(null, null, null, `select public.kete_review_fraud_case(1, 'dismissed', 'x')`), /permission denied/);

  // Escalation workflow: another administrator reviews; notes are required; the hold lifts only when closed.
  const queue = await as(adminA, S(9), 'password', `select id, rule from public.kete_fraud_cases where user_id = '${investor}' order by id`);
  assert.equal(queue.length, 4);
  const high = queue.find(c => c.rule === 'sensitive_change_unverified').id;
  const spread = queue.find(c => c.rule === 'network_spread').id;
  assert.deepEqual(await rpc(adminA, S(9), 'password', `select public.kete_review_fraud_case(${high}, 'reviewing')`), { status: 'reviewing', hold: true });
  await assert.rejects(as(adminA, S(9), 'password', `select public.kete_review_fraud_case(${high}, 'resolved', '')`), /Record a note/);
  assert.deepEqual(await rpc(adminA, S(9), 'password', `select public.kete_review_fraud_case(${high}, 'resolved', 'Investor confirmed the change by phone.')`), { status: 'resolved', hold: false });
  assert.equal((await status(S(1))).status, 'verified');
  await assert.rejects(as(adminA, S(9), 'password', `select public.kete_review_fraud_case(${high}, 'reviewing')`), /closed/);
  assert.deepEqual(await rpc(adminB, S(10), 'password', `select public.kete_review_fraud_case(${spread}, 'escalated', 'Three networks in ten minutes; awaiting callback.')`), { status: 'escalated', hold: true });
  assert.equal((await status(S(1))).status, 'held');
  await rpc(adminB, S(10), 'password', `select public.kete_review_fraud_case(${spread}, 'dismissed', 'Travelling investor confirmed.')`);
  assert.equal((await status(S(1))).status, 'verified');

  // Separation of duties: an administrator cannot review a case on their own account.
  await db.exec(`insert into auth.sessions (id, user_id) values ('${S(12)}', '${adminA}'), ('${S(13)}', '${adminA}'), ('${S(14)}', '${adminA}')`);
  for (const [n, c] of [[12, 'D'], [13, 'E'], [14, 'F']]) await rpc(adminA, S(n), 'password', 'select public.kete_register_session($1, $2)', [secret(c), 'Device']);
  const own = (await cases(adminA)).length && (await db.query(`select id from public.kete_fraud_cases where user_id = '${adminA}'`)).rows[0].id;
  await assert.rejects(as(adminA, S(9), 'password', `select public.kete_review_fraud_case(${own}, 'dismissed', 'Mine')`), /Another administrator/);

  // After closing, a new signal opens a fresh case; the review history is complete and append-only.
  await rpc(investor, S(2), 'password', `select public.kete_record_security_event('other_sessions_revoked')`).catch(() => {});
  await rpc(investor, S(2), 'password', `select public.kete_record_security_event('passkey_removed')`);
  assert.equal((await cases()).filter(c => c.rule === 'sensitive_change_unverified').length, 2);
  assert.equal((await status(S(1))).status, 'held');
  const reviews = (await db.query('select decision from public.kete_fraud_case_reviews order by id')).rows.map(r => r.decision);
  assert.deepEqual(reviews, ['reviewing', 'resolved', 'escalated', 'dismissed']);
  await assert.rejects(db.query(`update public.kete_fraud_case_reviews set note = 'x'`), /append-only/);
  await assert.rejects(db.query(`delete from public.kete_fraud_case_reviews`), /append-only/);

  // Repeated blocked orders on an unverified device open a review case.
  for (let i = 0; i < 3; i++) await rpc(investor, S(2), 'password', `select public.kete_record_security_event('order_blocked_unverified_device', '{"route":"mystocks"}')`);
  assert.ok((await cases()).some(c => c.rule === 'blocked_order_attempts'));

  // Account deletion removes cases and their history.
  await db.exec(`delete from auth.users where id = '${investor}'`);
  assert.equal((await db.query(`select count(*)::int as n from public.kete_fraud_cases where user_id = '${investor}'`)).rows[0].n, 0);
  await db.close();
});
