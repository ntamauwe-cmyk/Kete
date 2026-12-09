import assert from 'node:assert/strict';
import test from 'node:test';
import { latestMyStocksDailyResult, overallMyStocksResult, myStocksPerformanceHistory } from '../mystocks-portfolio-performance.js';

const source = {
  baseCurrency: 'USD',
  timeframe: '1D',
  cashFlowAdjusted: true,
  calculation: 'DAILY_MODIFIED_DIETZ_LINKED_TWR',
  points: [
    { timestamp: '2026-12-07T22:00:00Z', equity: 1000 },
    { timestamp: '2026-12-08T22:00:00Z', equity: 1150, netCashFlow: 100, dailyPnl: 50, dailyReturn: 0.05 }
  ]
};

test('returns the latest interval and excludes virtual deposits from profit', () => {
  const result = latestMyStocksDailyResult({ ...source, points: [...source.points].reverse() });
  assert.deepEqual(result, {
    start: source.points[0].timestamp, end: source.points[1].timestamp,
    cashFlow: 100, pnl: 50, returnPercent: 5
  });
});

test('supports cash-flow-adjusted losses and an unavailable percentage', () => {
  const point = { ...source.points[1], equity: 900, netCashFlow: -75, dailyPnl: -25, dailyReturn: null };
  const result = latestMyStocksDailyResult({ ...source, points: [source.points[0], point] });
  assert.equal(result.pnl, -25);
  assert.equal(result.returnPercent, null);
});

test('withholds unadjusted results, conflicting inputs and a single baseline', () => {
  assert.equal(latestMyStocksDailyResult({ ...source, cashFlowAdjusted: false }), null);
  assert.equal(latestMyStocksDailyResult({ ...source, points: [source.points[0]] }), null);
  assert.equal(latestMyStocksDailyResult({ ...source, points: [source.points[0], { ...source.points[1], dailyPnl: 150 }] }), null);
  assert.equal(latestMyStocksDailyResult({ ...source, points: [source.points[0], { ...source.points[1], equity: null }] }), null);
});

test('reports the complete broker history and excludes cumulative net deposits', () => {
  const data = { ...source, period: 'ALL', summary: {
    startEquity: 1000, endEquity: 1150, netCashFlow: 100, totalPnl: 50, totalReturn: 0.05
  } };
  assert.deepEqual(overallMyStocksResult(data), {
    start: source.points[0].timestamp, end: source.points[1].timestamp,
    pnl: 50, returnPercent: 5, cashFlow: 100
  });
  assert.equal(overallMyStocksResult({ ...data, period: '1M' }), null);
  assert.equal(overallMyStocksResult({ ...data, summary: { ...data.summary, totalPnl: 150 } }), null);
  assert.equal(overallMyStocksResult({ ...data, summary: { ...data.summary, endEquity: 1100 } }), null);
});

test('keeps historical equity, external cash flow and cumulative performance distinct', () => {
  const first = { ...source.points[0], netCashFlow: null, cumulativeReturn: 0 };
  const second = { ...source.points[1], cumulativeReturn: 0.05 };
  assert.deepEqual(myStocksPerformanceHistory({ ...source, points: [second, first] }), [
    { timestamp: first.timestamp, equity: 1000, cashFlow: null, pnl: null, returnPercent: 0 },
    { timestamp: second.timestamp, equity: 1150, cashFlow: 100, pnl: 50, returnPercent: 5 }
  ]);
  assert.deepEqual(myStocksPerformanceHistory({ ...source, points: [first, first, second] }), []);
  assert.deepEqual(myStocksPerformanceHistory({ ...source, cashFlowAdjusted: false }), []);
});
