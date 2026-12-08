import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeRecordedTrades } from '../portfolio-ledger.js';

const trade = (overrides = {}) => ({
  id: 'first', instrument_id: 'stock:ngx:example', symbol: 'EXAMPLE', instrument_name: 'Example',
  asset_type: 'stock', exchange: 'NGX', currency: 'NGN', side: 'buy',
  units: '10', unit_price: '100', executed_at: '2026-12-07T12:00:00Z', created_at: '2026-12-07T13:00:00Z',
  ...overrides
});

test('purchase fees increase basis and sale fees reduce realized results', () => {
  const result = summarizeRecordedTrades([
    trade({ trade_fees: '20' }),
    trade({ id: 'second', created_at: '2026-12-07T14:00:00Z', side: 'sell', units: '5', unit_price: '140', trade_fees: '10' })
  ]);
  assert.equal(result.open[0].units, 5);
  assert.equal(result.open[0].averageCost, 102);
  assert.equal(result.open[0].cost, 510);
  assert.equal(result.realized.get('NGN'), 180);
  assert.deepEqual(result.realizedPeriods, [{ period: '2026-12', currency: 'NGN', profit: 180 }]);
  assert.equal(result.incomplete.size, 0);
});

test('one minimum-sized position is retained and currencies do not mix', () => {
  const result = summarizeRecordedTrades([
    trade({ units: '0.00000001', unit_price: '1' }),
    trade({ currency: 'USD', units: '3', unit_price: '1' })
  ]);
  assert.deepEqual(result.open.map(row => row.units), [0.00000001, 3]);
  assert.deepEqual(result.invested, { NGN: 0.00000001, USD: 3 });
});

test('overselling a recorded balance flags an incomplete currency', () => {
  const result = summarizeRecordedTrades([
    trade({ units: '1' }),
    trade({ id: 'second', created_at: '2026-12-07T14:00:00Z', side: 'sell', units: '2', unit_price: '140', trade_fees: '10' })
  ]);
  assert.deepEqual([...result.incomplete], ['NGN']);
  assert.deepEqual(result.open, []);
  assert.equal(result.realized.get('NGN'), 35);
});

test('same-day trades are ordered by their recorded timestamp', () => {
  const ledger = summarizeRecordedTrades([
    trade({ id: 'second', created_at: '2026-12-07T14:00:00Z', side: 'sell', units: '10', unit_price: '120' }),
    trade()
  ]);
  assert.equal(ledger.realized.get('NGN'), 200);
  assert.equal(ledger.incomplete.size, 0);
});

test('monthly results keep sales in the sale month and in their original currency', () => {
  const ledger = summarizeRecordedTrades([
    trade(),
    trade({ currency: 'USD', units: '1' }),
    trade({ id: 'b', side: 'sell', units: '1', unit_price: '120', currency: 'USD', executed_at: '2027-01-10T12:00:00Z' }),
    trade({ id: 'c', side: 'sell', units: '1', unit_price: '70', executed_at: '2027-02-09T12:00:00Z' })
  ]);
  assert.deepEqual(ledger.realizedPeriods, [
    { period: '2027-02', currency: 'NGN', profit: -30 },
    { period: '2027-01', currency: 'USD', profit: 20 }
  ]);
});
