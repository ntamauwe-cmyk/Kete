import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stockRisk } from '../stock-risk.js';

const daily = closes => closes.map((close, index) => ({ close, time: new Date(Date.UTC(2026, 0, 1 + index)).toISOString() }));

test('too little history gives no risk level', () => {
  assert.deepEqual(stockRisk(daily([10, 11, 12])), { level: null, label: 'Not enough history yet' });
  assert.equal(stockRisk(null).level, null);
});

test('a steady price is low risk', () => {
  const closes = Array.from({ length: 30 }, (_, i) => 100 * (1 + (i % 2 ? 0.001 : -0.001)));
  assert.equal(stockRisk(daily(closes)).level, 'low');
});

test('a price that swings hard every day is high risk', () => {
  const closes = Array.from({ length: 30 }, (_, i) => (i % 2 ? 110 : 90));
  assert.equal(stockRisk(daily(closes)).label, 'High risk');
});

test('bad points are ignored', () => {
  const bars = daily(Array.from({ length: 12 }, () => 50));
  bars.push({ close: -1, time: 'x' }, { close: NaN, time: bars[0].time });
  assert.equal(stockRisk(bars).level, 'low');
});

import { latestDay } from '../stock-risk.js';

test('latest day takes open from the first bar and close from the last bar of that day', () => {
  const bars = [
    { time: '2026-12-10T15:00:00Z', open: 9, high: 9.5, low: 8.8, close: 9.2 },
    { time: '2026-12-11T09:00:00Z', open: 10, high: 10.4, low: 9.9, close: 10.2 },
    { time: '2026-12-11T12:00:00Z', open: 10.2, high: 11, low: 9.7, close: 10.8 },
    { time: '2026-12-11T15:00:00Z', close: 10.6 }
  ];
  assert.deepEqual(latestDay(bars), { day: '2026-12-11', open: 10, high: 11, low: 9.7, close: 10.6 });
  assert.equal(latestDay([]), null);
});
