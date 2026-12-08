import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateAnnualFundCost } from '../learn-workspace.js';

test('annual expenses are calculated from the entered percentage rate', () => {
  assert.equal(estimateAnnualFundCost(100_000, 0.15), 150);
  assert.equal(estimateAnnualFundCost(200_000, 0.5), 1_000);
  assert.equal(estimateAnnualFundCost(100_000, 0), 0);
  assert.equal(estimateAnnualFundCost(0, 1), 0);
});

test('invalid amounts and percentages are rejected', () => {
  assert.throws(() => estimateAnnualFundCost(-100, 1), RangeError);
  assert.throws(() => estimateAnnualFundCost(100, -1), RangeError);
  assert.throws(() => estimateAnnualFundCost(100, 101), RangeError);
  assert.throws(() => estimateAnnualFundCost(100, NaN), RangeError);
});
