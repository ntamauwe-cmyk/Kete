import assert from 'node:assert/strict';
import test from 'node:test';
import { assessPortfolioHealth } from '../portfolio-health.js';
import { planReviewLink, planReviewMarkup } from '../model-allocations.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const row = (symbol, asset, value, currency = 'NGN') => ({ symbol, asset, currency, units: 1, cost: value, marketValue: value });
const link = (holdings, band, currency = 'NGN') => {
  const portfolio = assessPortfolioHealth(holdings, band).portfolios.find(item => item.currency === currency);
  return planReviewLink(holdings, band, currency, portfolio.checks);
};

test('a single stock under a conservative profile links to the conservative plan with the largest gaps', () => {
  const result = link([row('MTNN', 'stock', 76850)], 'conservative');
  assert.equal(result.planKey, 'conservative');
  assert.equal(result.growthPlan, 25);
  assert.equal(result.growthNow, 100);
  assert.deepEqual(result.differences.map(line => line.asset), ['stock', 'bond']);
  assert.deepEqual(result.reasons.sort(), ['diversification', 'riskFit']);
  const html = planReviewMarkup(result, { escape: esc });
  assert.match(html, /Conservative plan/);
  assert.match(html, /Individual stocks: 100\.0% now, 5% in the plan; Government bonds and Treasury bills: 0\.0% now, 55% in the plan/);
  assert.match(html, /data-plan-open="conservative" data-plan-currency="NGN"/);
  assert.doesNotMatch(html, /\b(buy|sell)\b/i, 'never tells the investor to trade');
});

test('no link when the mix and spread are within range, or without a risk profile', () => {
  const spread = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const balanced = [...spread.slice(0, 5).map(s => row(s, 'etf', 10)), ...spread.slice(5).map(s => row(s, 'bond', 10))];
  assert.equal(link(balanced, 'balanced'), null);
  assert.equal(link([row('MTNN', 'stock', 100)], null), null);
});

test('only flagged currencies get a link, measured by that currency alone', () => {
  const holdings = [row('MTNN', 'stock', 1000), row('SCOM', 'stock', 500, 'KES'), ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(s => row(s, 'bond', 100, 'KES'))];
  const ngn = link(holdings, 'growth', 'NGN');
  assert.equal(ngn.currency, 'NGN');
  assert.deepEqual(ngn.reasons, ['diversification']);
  assert.equal(ngn.growthNow, 100);
});

test('values without market prices are compared by recorded cost and say so', () => {
  const result = link([{ symbol: 'MTNN', asset: 'stock', currency: 'NGN', units: 10, cost: 2000, marketValue: null }], 'balanced');
  assert.equal(result.basis, 'recorded cost');
  assert.match(planReviewMarkup(result, { escape: esc }), /measured by recorded cost/);
});
