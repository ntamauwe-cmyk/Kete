import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateIndicators } from '../chart-data.js';

test('SMA and two-standard-deviation Bollinger Bands use 20 closing prices', () => {
  const close = Array.from({ length: 21 }, (_, index) => index + 1);
  const indicators = calculateIndicators(close);
  const deviation = Math.sqrt(33.25);
  assert.equal(indicators.sma[18], null);
  assert.equal(indicators.sma[19], 10.5);
  assert.equal(indicators.sma[20], 11.5);
  assert.equal(indicators.upper[19], 10.5 + 2 * deviation);
  assert.equal(indicators.lower[19], 10.5 - 2 * deviation);
});

test('RSI uses Wilder smoothing, aligns the seed and handles flat prices', () => {
  const alternating = Array.from({ length: 16 }, (_, index) => index % 2 + 1);
  const indicators = calculateIndicators(alternating);
  assert.equal(indicators.rsi[13], null);
  assert.equal(indicators.rsi[14], 50);
  assert.ok(Math.abs(indicators.rsi[15] - 53.5714285714) < 0.000001);
  assert.equal(calculateIndicators(Array(15).fill(10)).rsi[14], 50);
  assert.equal(calculateIndicators(Array.from({ length: 15 }, (_, index) => 20 - index)).rsi[14], 0);
});

test('MACD seeds its 12 and 26 bar EMAs and a 9 bar signal before the histogram', () => {
  const close = Array.from({ length: 40 }, (_, index) => index + 1);
  const indicators = calculateIndicators(close);
  assert.equal(indicators.macd[24], null);
  assert.equal(indicators.macd[25], 7);
  assert.equal(indicators.signal[32], null);
  assert.equal(indicators.signal[33], 7);
  assert.equal(indicators.histogram[33], 0);
  assert.equal(indicators.rsi[14], 100);
});
