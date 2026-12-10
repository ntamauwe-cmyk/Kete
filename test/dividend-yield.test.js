import test from 'node:test';
import assert from 'node:assert/strict';
import { paidCashYield } from '../dividend-yield.js';

const quote = { symbol: 'SCOM.KE', currency: 'KES', price: 40, lastPriceUpdate: '2026-12-08T20:00:00Z' };
const paid = (id, amount, date, currency = 'KES') => ({
  id, symbol: 'SCOM.KE', currency, amount, status: 'PAID', paymentDate: date
});

test('cash-distribution yield uses paid per-share amounts and the dated price', () => {
  const first = paid('one', 0.8, '2026-02-10');
  const second = paid('two', 0.4, '2026-09-09');
  const result = paidCashYield(quote, [first, first, second, paid('old', 4, '2025-12-06'), {
    ...paid('future', 3, '2026-12-10'), status: 'DECLARED'
  }]);
  assert.equal(result.percent.toFixed(2), '3.00');
  assert.equal(result.paidPerShare.toFixed(2), '1.20');
  assert.equal(result.asOf, '2026-12-08T20:00:00Z');
});

test('excludes unverified currencies, missing dates and unresolved payment histories', () => {
  assert.equal(paidCashYield(quote, [paid('one', 1, '2026-05-22', 'USD')]), null);
  assert.equal(paidCashYield(quote, [paid('one', 1, null)]), null);
  assert.equal(paidCashYield(quote, []), null);
  assert.equal(paidCashYield({ ...quote, lastPriceUpdate: null }, [paid('one', 1, '2026-05-22')]), null);
});
