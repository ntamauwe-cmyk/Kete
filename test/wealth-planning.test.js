import assert from 'node:assert/strict';
import test from 'node:test';
import { goalProgress, illustrateInflation, validateGoal } from '../wealth-planning.js';

const goal = {
  kind: 'home',
  title: '  First home  ',
  currency: 'NGN',
  target_amount: '1000.01',
  saved_amount: '200.10',
  target_date: '2027-02-28'
};

test('goal validation normalizes owner-editable fields and accepts each goal type', () => {
  for (const kind of ['retirement', 'home', 'education', 'emergency', 'relocation']) {
    assert.deepEqual(validateGoal({ ...goal, kind, user_id: 'cannot change owner' }), {
      kind,
      title: 'First home',
      currency: 'NGN',
      target_amount: 1000.01,
      saved_amount: 200.1,
      target_date: '2027-02-28'
    });
  }
});

test('goal validation rejects invalid fields and calendar dates', () => {
  for (const change of [
    { kind: 'unknown' }, { title: '  ' }, { title: 'a'.repeat(81) }, { currency: 'n/a' },
    { target_amount: '' }, { target_amount: 0 }, { target_amount: 1e12 + 1 }, { saved_amount: -1 },
    { saved_amount: '' }, { saved_amount: 0.001 }, { target_date: '2027-02-29' },
    { target_date: '2028-13-01' }, { target_date: '0000-01-01' }
  ]) assert.throws(() => validateGoal({ ...goal, ...change }), RangeError);
  assert.equal(validateGoal({ ...goal, target_date: '2028-02-29' }).target_date, '2028-02-29');
});

test('progress uses month-end calendar dates and rounds monthly savings up to cents', () => {
  assert.deepEqual(goalProgress(validateGoal(goal), '2026-11-30'), {
    remaining: 799.91,
    months: 3,
    monthlyAmount: 266.64,
    percent: 20,
    timing: 'upcoming'
  });
  assert.equal(goalProgress(validateGoal(goal), '2027-02-27').months, 1);
  assert.equal(goalProgress(validateGoal({ ...goal, target_date: '2027-03-01' }), '2027-02-01').months, 1);
  assert.equal(goalProgress(validateGoal({ ...goal, target_date: '2027-03-02' }), '2027-02-01').months, 2);
});

test('past, due, completed and almost completed goals have distinct progress', () => {
  const dueGoal = validateGoal(goal);
  assert.equal(goalProgress(dueGoal, '2027-02-28').timing, 'today');
  assert.equal(goalProgress(dueGoal, '2027-02-28').monthlyAmount, null);
  assert.equal(goalProgress(dueGoal, '2027-03-01').timing, 'past');
  assert.equal(goalProgress(dueGoal, '2027-03-01').monthlyAmount, null);
  const funded = goalProgress(validateGoal({ ...goal, saved_amount: '1000.02' }), '2027-03-01');
  assert.deepEqual(funded, { remaining: 0, months: 0, monthlyAmount: 0, percent: 100, timing: 'past' });
  const almostFunded = goalProgress(validateGoal({ ...goal, saved_amount: '1000.00' }), '2027-01-01');
  assert.equal(almostFunded.remaining, 0.01);
  assert.equal(almostFunded.percent, 99);
});

test('purchasing-power illustration applies the same compounded price factor both ways', () => {
  const value = illustrateInflation({ amount: 100_000, years: 2, annualRate: 10 });
  assert.ok(Math.abs(value.futureCost - 121_000) < 1e-8);
  assert.ok(Math.abs(value.purchasingPower - 100_000 / 1.21) < 1e-8);
});

test('zero inflation keeps buying power and deflation increases it', () => {
  assert.deepEqual(illustrateInflation({ amount: 100, years: 20, annualRate: 0 }), {
    futureCost: 100,
    purchasingPower: 100
  });
  const falling = illustrateInflation({ amount: 100, years: 2, annualRate: -20 });
  assert.ok(Math.abs(falling.futureCost - 64) < 1e-8);
  assert.ok(falling.purchasingPower > 100);
});

test('purchasing-power illustration rejects invalid assumptions', () => {
  const valid = { amount: 100, years: 2, annualRate: 10 };
  for (const change of [
    { amount: 0 }, { amount: Infinity }, { years: 0 }, { years: 1.5 },
    { years: 51 }, { annualRate: -26 }, { annualRate: 101 }, { annualRate: NaN }
  ]) assert.throws(() => illustrateInflation({ ...valid, ...change }), RangeError);
});
