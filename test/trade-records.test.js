import assert from 'node:assert/strict';
import test from 'node:test';
import { deletionBlocker } from '../trade-records.js';

const t = (id, side, units, executed_at, extra = {}) => ({ id, instrument_id: 'STOCK:NGX:MTNN', symbol: 'MTNN', side, units: String(units), currency: 'NGN ', executed_at, created_at: executed_at, ...extra });

test('a buy can be deleted when no later sale needs its units', () => {
  const trades = [t('a', 'buy', 100, '2026-01-01'), t('b', 'buy', 50, '2026-02-01'), t('c', 'sell', 100, '2026-03-01')];
  assert.equal(deletionBlocker(trades, 'b'), null, 'the remaining 100 units still cover the sale');
  assert.match(deletionBlocker(trades, 'a'), /later recorded sale of MTNN uses these units/);
  assert.equal(deletionBlocker(trades, 'c'), null, 'sales can always be deleted');
});

test('other listings, currencies and already-incomplete records do not block', () => {
  const trades = [t('a', 'buy', 10, '2026-01-01'), t('x', 'sell', 10, '2026-02-01', { currency: 'USD' }), t('y', 'sell', 5, '2026-02-01', { instrument_id: 'stock:ngx:dangcem' })];
  assert.equal(deletionBlocker(trades, 'a'), null);
  const broken = [t('s', 'sell', 5, '2026-01-01'), t('b', 'buy', 5, '2026-02-01')];
  assert.equal(deletionBlocker(broken, 'b'), null, 'a ledger that was already short is not made worse by this rule');
  assert.match(deletionBlocker(trades, 'missing'), /no longer exists/);
});

test('timing matters: a buy after the sale does not cover it', () => {
  const trades = [t('a', 'buy', 10, '2026-01-01'), t('s', 'sell', 10, '2026-02-01'), t('late', 'buy', 10, '2026-03-01')];
  assert.equal(deletionBlocker(trades, 'late'), null);
  assert.match(deletionBlocker(trades, 'a'), /Delete that sale first/);
});
