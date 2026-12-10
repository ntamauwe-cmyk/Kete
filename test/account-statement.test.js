import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStatement, statementCsv, statementMarkup, statementNotice, validatePeriod } from '../account-statement.js';
import { summarizeRecordedTrades } from '../portfolio-ledger.js';

let n = 0;
const t = (side, units, price, executed_at, extra = {}) => ({ id: String(++n).padStart(3, '0'), instrument_id: 'stock:ngx:mtnn', symbol: 'MTNN', instrument_name: 'MTN Nigeria', asset_type: 'stock', exchange: 'NGX',
  side, units: String(units), unit_price: String(price), trade_fees: extra.fees ?? 0, currency: 'NGN', executed_at, created_at: executed_at, note: null, ...extra });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (value, currency) => `${currency} ${Number(value).toFixed(2)}`;
const trades = [
  t('buy', 100, 200, '2025-11-03T10:00:00Z', { fees: 100 }),
  t('buy', 100, 300, '2026-02-01T10:00:00Z', { fees: 100 }),
  t('sell', 50, 400, '2026-03-15T10:00:00Z', { fees: 50 }),
  t('buy', 10, 50, '2026-03-20T09:00:00Z', { currency: 'USD', symbol: 'VOO', instrument_id: 'etf:nyse:voo', exchange: 'NYSE' }),
  t('sell', 20, 500, '2026-07-01T10:00:00Z')
];

test('periods are validated', () => {
  assert.deepEqual(validatePeriod('2026-01-01', '2026-06-30', '2026-12-10'), { from: '2026-01-01', to: '2026-06-30' });
  for (const [from, to, message] of [['2026-02-30', '2026-03-01', /valid/], ['2026-05-01', '2026-04-01', /on or before/], ['2026-01-01', '2026-12-11', /future/], ['2010-01-01', '2026-01-01', /ten years/]]) {
    assert.throws(() => validatePeriod(from, to, '2026-12-10'), message);
  }
});

test('opening, activity, closing and totals follow the period boundaries', () => {
  const statement = buildStatement(trades, { from: '2026-01-01', to: '2026-06-30', today: '2026-12-10' });
  assert.deepEqual(statement.activity.map(trade => trade.side + trade.units), ['buy100', 'sell50', 'buy10']);
  assert.deepEqual(statement.opening.map(row => [row.symbol, row.units]), [['MTNN', 100]]);
  assert.deepEqual(statement.closing.map(row => [row.symbol, row.units]).sort(), [['MTNN', 150], ['VOO', 10]]);
  const ngn = statement.totals.find(row => row.currency === 'NGN');
  assert.equal(ngn.trades, 2);
  assert.equal(ngn.bought, 30000);
  assert.equal(ngn.sold, 20000);
  assert.equal(ngn.fees, 150);
  assert.equal(ngn.openingCost, 20100);
  // Weighted average cost (20,100 + 30,100) / 200 = 251 per unit; 50 sold at 400 less 50 fees.
  assert.equal(ngn.realized, 7400);
  assert.equal(ngn.incomplete, false);
  // The period result matches the ledger's own cumulative figure.
  const ledger = summarizeRecordedTrades(trades.filter(trade => trade.executed_at < '2026-07'));
  assert.equal(ngn.realized, ledger.realized.get('NGN'));
  assert.equal(statement.totals.find(row => row.currency === 'USD').bought, 500);
});

test('UTC day boundaries are inclusive and missing purchases are flagged', () => {
  const edge = buildStatement(trades, { from: '2026-03-15', to: '2026-03-15', today: '2026-12-10' });
  assert.equal(edge.activity.length, 1);
  const oversold = buildStatement([t('sell', 5, 10, '2026-01-02T00:00:00Z')], { from: '2026-01-01', to: '2026-01-31', today: '2026-12-10' });
  assert.equal(oversold.totals[0].incomplete, true);
  const empty = buildStatement([], { from: '2026-01-01', to: '2026-01-31', today: '2026-12-10' });
  assert.deepEqual([empty.activity, empty.totals, empty.closing], [[], [], []]);
});

test('CSV is spreadsheet-safe and complete', () => {
  const risky = [t('buy', 1, 10, '2026-01-05T00:00:00Z', { instrument_name: '=HYPERLINK("http://x")', note: 'line1\nline2, "quoted"' })];
  const statement = buildStatement(risky, { from: '2026-01-01', to: '2026-01-31', today: '2026-12-10' });
  const csv = statementCsv(statement, { holder: '@admin', generatedAt: new Date('2026-12-10T12:00:00Z') });
  assert.ok(csv.startsWith('\uFEFF'));
  assert.match(csv, /"'=HYPERLINK\(""http:\/\/x""\)"/);
  assert.match(csv, /Account holder,'@admin/);
  assert.match(csv, /"line1\nline2, ""quoted"""/);
  assert.match(csv, /2026-01-05T00:00:00\.000Z,buy,MTNN/);
  assert.match(csv, /Period \(UTC\),2026-01-01 to 2026-01-31/);
  assert.match(csv, /not a broker statement/);
  assert.match(csv, /\r\n$/);
});

test('markup escapes recorded text and carries the notice', () => {
  const statement = buildStatement([t('buy', 1, 10, '2026-01-05T00:00:00Z', { symbol: '<img src=x onerror=alert(1)>' })], { from: '2026-01-01', to: '2026-01-31', today: '2026-12-10' });
  const html = statementMarkup(statement, { holder: '<b>Ada</b>', escape: esc, money, generatedAt: new Date('2026-12-10T12:00:00Z') });
  assert.doesNotMatch(html, /<img|<b>Ada/);
  assert.match(html, /&lt;b&gt;Ada/);
  assert.match(html, /not a broker statement/);
  assert.match(statementNotice, /official record/);
  assert.match(html, /2026-01-01 to 2026-01-31/);
});
