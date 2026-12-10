import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTaxLots, lotMethodNote, taxLotsMarkup, valueLots } from '../tax-lots.js';

let n = 0;
const t = (side, units, unit_price, executed_at, extra = {}) => ({ id: String(++n).padStart(3, '0'), instrument_id: 'STOCK:NGX:DANGCEM', symbol: 'DANGCEM', instrument_name: 'Dangote Cement', asset_type: 'stock',
  side, units: String(units), unit_price: String(unit_price), trade_fees: extra.fees ?? 0, currency: 'NGN ', executed_at, created_at: executed_at, ...extra });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (value, currency) => `${currency} ${value.toFixed(2)}`;

test('sales consume the oldest lots first, with fees in cost and proceeds', () => {
  const trades = [
    t('sell', 30, 400, '2026-06-01', { fees: 60 }),
    t('buy', 100, 200, '2025-01-10', { fees: 100 }),
    t('buy', 50, 300, '2026-03-01'),
  ];
  const [listing] = buildTaxLots(trades);
  assert.equal(listing.key, 'stock:ngx:dangcem:NGN');
  assert.equal(listing.incomplete, false);
  assert.deepEqual(listing.open.map(lot => [lot.acquired, lot.units]), [['2025-01-10', 70], ['2026-03-01', 50]]);
  const [sale] = listing.disposals;
  assert.equal(sale.lots.length, 1);
  assert.equal(sale.lots[0].cost, 30 * 201);
  assert.equal(sale.lots[0].proceeds, 30 * 398);
  assert.equal(sale.gain, 30 * 197);
  assert.equal(sale.lots[0].daysHeld, 507);
});

test('a sale spanning lots splits across them; selling more than recorded is flagged', () => {
  const [listing] = buildTaxLots([t('buy', 10, 100, '2026-01-01'), t('buy', 10, 200, '2026-02-01'), t('sell', 15, 300, '2026-03-01'), t('sell', 10, 300, '2026-04-01')]);
  const [first, second] = listing.disposals;
  assert.deepEqual(first.lots.map(lot => lot.units), [10, 5]);
  assert.equal(first.gain, 10 * 200 + 5 * 100);
  assert.equal(second.units, 5);
  assert.equal(second.unmatchedUnits, 5);
  assert.equal(listing.incomplete, true);
  assert.deepEqual(listing.open, []);
});

test('fractional units net to zero without floating-point residue; currencies stay separate', () => {
  const listings = buildTaxLots([t('buy', 0.1, 10, '2026-01-01'), t('buy', 0.2, 10, '2026-01-02'), t('sell', 0.3, 12, '2026-01-03'), t('buy', 1, 5, '2026-01-01', { currency: 'USD' })]);
  assert.equal(listings.length, 2);
  assert.deepEqual(listings.find(l => l.currency === 'NGN').open, []);
  assert.equal(listings.find(l => l.currency === 'USD').open[0].units, 1);
});

test('unrealized results need a real price', () => {
  const [listing] = buildTaxLots([t('buy', 10, 100, '2026-01-01', { fees: 10 })]);
  const asOf = new Date('2026-12-10T00:00:00Z');
  const [priced] = valueLots(listing, 150, asOf);
  assert.equal(priced.gain, 10 * (150 - 101));
  assert.equal(priced.daysHeld, 343);
  const [unpriced] = valueLots(listing, undefined, asOf);
  assert.equal(unpriced.gain, null);
  assert.equal(valueLots(listing, 0, asOf)[0].value, null);
});

test('markup escapes names, labels missing prices and states the method', () => {
  const trades = [t('buy', 10, 100, '2026-01-01', { symbol: '<script>x</script>' })];
  const html = taxLotsMarkup(trades, { escape: esc, money, asOf: new Date('2026-12-10T00:00:00Z') });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Price unavailable/);
  assert.match(html, /first in, first out/);
  assert.match(lotMethodNote, /tax professional/);
  const priced = taxLotsMarkup(trades, { prices: new Map([['stock:ngx:dangcem:NGN', 120]]), escape: esc, money });
  assert.match(priced, /NGN 200\.00/);
  assert.equal(taxLotsMarkup([], { escape: esc, money }), '');
});
