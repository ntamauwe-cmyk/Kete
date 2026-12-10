import test from 'node:test';
import assert from 'node:assert/strict';
import { myStocksChartRange, myStocksChartHistory, myStocksRequestWindows } from '../mystocks-chart-data.js';

const now = new Date('2026-12-09T11:00:00Z');
const data = {
  symbol: 'SCOM.KE', currency: 'KES', interval: '15m', exchange: 'NSE',
  candles: [
    { timestamp: '2026-12-08T10:00:00Z', close: 34, open: 33, high: 35, low: 33, volume: 30, ohlcAvailable: true, volumeAvailable: true },
    { timestamp: '2026-12-09T10:00:00Z', close: 36, open: 36, high: 36, low: 36, volume: 0, ohlcAvailable: false, volumeAvailable: false }
  ],
  meta: { samplingCadenceSeconds: 14400, intradayObservationCount: 2 }
};

test('uses the latest actual trading day and suppresses source-derived OHLC and missing volume', () => {
  const range = myStocksChartRange('1D', now);
  assert.equal(range.interval, '15m');
  assert.equal(range.to, '2026-12-09');
  const history = myStocksChartHistory(data, 'SCOM.KE', '1D', range);
  assert.equal(history.visibleIndex, 1);
  assert.equal(history.currency, 'KES');
  assert.equal(history.bars[1].open, null);
  assert.equal(history.bars[1].volume, null);
  assert.equal(history.samplingCadenceSeconds, 14400);
});

test('checks listing identity and interval before showing bars', () => {
  assert.throws(() => myStocksChartHistory(data, 'SCOM.NG', '1D', myStocksChartRange('1D', now)));
  assert.throws(() => myStocksChartHistory(data, 'SCOM.KE', '1M', myStocksChartRange('1M', now)));
});

test('long daily and weekly chart requests use contiguous bounded date windows', () => {
  const year = myStocksRequestWindows(myStocksChartRange('1Y', now));
  const fiveYears = myStocksRequestWindows(myStocksChartRange('5Y', now));
  assert.ok(year.length > 1);
  assert.ok(fiveYears.length > year.length);
  assert.equal(fiveYears.at(-1).to, '2026-12-09');
  for (const [index, window] of fiveYears.entries()) {
    assert.equal(new Date(window.from).getUTCDay(), 1);
    assert.ok(Date.parse(window.to) - Date.parse(window.from) < 280 * 86400000);
    if (index > 0) assert.equal(Date.parse(window.from) - Date.parse(fiveYears[index - 1].to), 86400000);
  }
});
