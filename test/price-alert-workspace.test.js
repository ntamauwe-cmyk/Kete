import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluatePriceTargets } from '../price-alert-workspace.js';

test('price targets require current, matching quotes and include equality in each direction', () => {
  const now = Date.parse('2026-12-09T12:00:00Z');
  const criterion = { active: true, symbol: 'SCOM.KE', currency: 'KES', exchange: 'NSE', target_price: '23.50' };
  const targets = [
    { ...criterion, id: 'upper', direction: 'at_or_above' },
    { ...criterion, id: 'lower', direction: 'at_or_below' },
    { ...criterion, id: 'unmet', direction: 'at_or_below', target_price: '22' },
    { ...criterion, id: 'wrong market', exchange: 'JSE', direction: 'at_or_above' },
    { ...criterion, id: 'wrong currency', currency: 'ZAR', direction: 'at_or_above' },
    { ...criterion, id: 'paused', active: false, direction: 'at_or_above' }
  ];
  const quote = { symbol: 'SCOM.KE', currency: 'KES', exchange: 'NSE', price: 23.50, asOf: '2026-12-09T11:45:00Z' };
  const results = evaluatePriceTargets(targets, [quote], now);
  assert.deepEqual([...results.keys()], ['upper', 'lower', 'unmet']);
  assert.equal(results.get('upper').reached, true);
  assert.equal(results.get('lower').reached, true);
  assert.equal(results.get('unmet').reached, false);

  for (const update of [
    { asOf: '2026-12-09T10:00:00Z' }, { asOf: '2026-12-09T12:15:00Z' },
    { asOf: null }, { price: 0 }, { dataQuality: { stale: true } }
  ]) {
    assert.equal(evaluatePriceTargets(targets, [{ ...quote, ...update }], now).size, 0);
  }
});
