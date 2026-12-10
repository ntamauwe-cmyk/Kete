import assert from 'node:assert/strict';
import test from 'node:test';
import { projectScenario } from '../scenario-projection.js';

test('zero return keeps the full contribution total', () => {
  const result = projectScenario({ starting: 0, monthly: 50_000, years: 15, annualRate: 0 });
  assert.equal(result.value, 9_000_000);
  assert.equal(result.growth, 0);
  assert.equal(result.timeline.length, 15);
  assert.equal(result.timeline[0].value, 600_000);
});

test('the entered annual return is effective across twelve monthly periods', () => {
  const result = projectScenario({ starting: 1_000, monthly: 0, years: 2, annualRate: 10 });
  assert.ok(Math.abs(result.value - 1_210) < 1e-9);
  assert.ok(Math.abs(result.growth - 210) < 1e-9);
});

test('month-end payments receive returns from the following month', () => {
  const result = projectScenario({ starting: 1_000, monthly: 100, years: 1, annualRate: 10 });
  const monthlyRate = 1.1 ** (1 / 12) - 1;
  const expected = 1_100 + 100 * (1.1 - 1) / monthlyRate;
  assert.ok(Math.abs(result.value - expected) < 1e-9);
  assert.equal(result.contributed, 2_200);
});

test('negative returns produce a loss while contributions stay intact', () => {
  const result = projectScenario({ starting: 1_000, monthly: 0, years: 1, annualRate: -20 });
  assert.ok(Math.abs(result.value - 800) < 1e-9);
  assert.ok(Math.abs(result.growth + 200) < 1e-9);
});

test('invalid amounts, time horizons and annual returns are rejected', () => {
  const valid = { starting: 0, monthly: 50_000, years: 15, annualRate: 0 };
  for (const invalid of [
    { starting: -1 }, { monthly: Infinity }, { years: 0 }, { years: 1.5 },
    { years: 51 }, { annualRate: 51 }, { annualRate: -51 }, { annualRate: NaN }
  ]) {
    assert.throws(() => projectScenario({ ...valid, ...invalid }), RangeError);
  }
});
