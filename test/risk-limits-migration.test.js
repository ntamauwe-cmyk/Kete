import assert from 'node:assert/strict';
import test from 'node:test';
import { supabaseDatabase } from './support/supabase-pglite.js';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

test('risk limits are private to their owner, validated and timestamped', { timeout: 120000 }, async () => {
  const { db, as } = await supabaseDatabase(['20261210125836_device_sessions_activity_log.sql', '20261210154505_investor_risk_limits.sql']);
  await db.exec(`insert into auth.users values ('${owner}', 'o@example.test'), ('${other}', 'x@example.test')`);
  const save = (uid, values) => as(uid, null, 'password', `insert into public.investor_risk_limits (max_holding_pct, max_growth_pct, min_holdings, alerts_enabled) values ($1, $2, $3, $4) returning user_id, updated_at`, values);

  const [row] = await save(owner, [20, 60, 6, true]);
  assert.equal(row.user_id, owner);
  await save(other, [30, 90, 3, false]);
  assert.deepEqual((await as(owner, null, 'password', 'select user_id, max_holding_pct from public.investor_risk_limits')).map(r => [r.user_id, Number(r.max_holding_pct)]), [[owner, 20]]);

  // Owners can change and remove their own limits; updated_at moves forward.
  await db.exec(`update public.investor_risk_limits set updated_at = now() - interval '1 day' where user_id = '${owner}'`);
  const [changed] = await as(owner, null, 'password', 'update public.investor_risk_limits set max_holding_pct = 25 returning max_holding_pct, updated_at');
  assert.equal(Number(changed.max_holding_pct), 25);
  assert.ok(Date.now() - new Date(changed.updated_at).getTime() < 60000);

  // Another investor's row is invisible and unchangeable; user_id cannot be chosen or changed.
  assert.equal((await as(owner, null, 'password', `update public.investor_risk_limits set max_holding_pct = 50 where user_id = '${other}' returning user_id`)).length, 0);
  assert.equal((await as(owner, null, 'password', `delete from public.investor_risk_limits where user_id = '${other}' returning user_id`)).length, 0);
  await assert.rejects(as(owner, null, 'password', `update public.investor_risk_limits set user_id = '${other}'`), /permission denied/);
  await assert.rejects(as(owner, null, 'password', `insert into public.investor_risk_limits (user_id, max_holding_pct, max_growth_pct, min_holdings) values ('${other}', 20, 50, 5)`), /permission denied/);
  await assert.rejects(as(null, null, null, 'select * from public.investor_risk_limits'), /permission denied/);
  await assert.rejects(as(owner, null, 'password', 'select kete_private.touch_risk_limits()'), /permission denied/);

  // Validation.
  for (const values of [[4, 50, 5, true], [101, 50, 5, true], [20, -1, 5, true], [20, 101, 5, true], [20, 50, 0, true], [20, 50, 51, true]]) {
    await assert.rejects(as(owner, null, 'password', 'update public.investor_risk_limits set max_holding_pct = $1, max_growth_pct = $2, min_holdings = $3, alerts_enabled = $4', values), /check constraint/);
  }
  await assert.rejects(save(owner, [20, 60, 6, true]), /duplicate key/);

  assert.equal((await as(owner, null, 'password', 'delete from public.investor_risk_limits returning user_id')).length, 1);
  await db.exec(`delete from auth.users where id = '${other}'`);
  assert.equal((await db.query('select count(*)::int as n from public.investor_risk_limits')).rows[0].n, 0);
  await db.close();
});
