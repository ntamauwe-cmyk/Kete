import assert from 'node:assert/strict';
import test from 'node:test';
import { assessPortfolioHealth, healthDisclaimer } from '../portfolio-health.js';
import { valueHoldings } from '../portfolio-valuation.js';

const holding = (symbol, asset, value, { currency = 'NGN', priced = true, units = 1 } = {}) =>
  ({ symbol, asset, currency, units, cost: value, marketValue: priced ? value : null });
const even = (count, assets, options) => Array.from({ length: count }, (_, i) => holding(`S${i}`, assets[i % assets.length], 1000, options));
const check = (portfolio, id) => portfolio.checks.find(item => item.id === id);

test('a spread, fully priced portfolio inside its risk band scores Good', () => {
  const [result] = assessPortfolioHealth(even(10, ['stock', 'bond']), 'balanced').portfolios;
  assert.equal(result.score, 100);
  assert.equal(result.grade, 'Good');
  assert.equal(result.basis, 'market value');
  assert.ok(result.checks.every(item => item.status === 'pass' && item.review === ''));
  assert.equal(check(result, 'riskFit').measured, '50.0% growth assets');
});

test('a single-stock portfolio is flagged for concentration and spread but not for risk fit on a Growth profile', () => {
  const [result] = assessPortfolioHealth([holding('DANGCEM', 'stock', 500000)], 'growth').portfolios;
  assert.deepEqual(result.checks.map(item => item.status), ['concern', 'concern', 'pass', 'pass']);
  assert.equal(result.score, 40);
  assert.equal(result.grade, 'Needs attention');
  assert.match(check(result, 'concentration').explanation, /DANGCEM is 100\.0%/);
  assert.match(check(result, 'concentration').review, /DANGCEM/);
});

test('risk mismatches are measured in both directions with a review margin', () => {
  const conservativeAllStocks = assessPortfolioHealth(even(10, ['stock', 'etf']), 'conservative').portfolios[0];
  assert.equal(check(conservativeAllStocks, 'riskFit').status, 'concern');
  assert.match(check(conservativeAllStocks, 'riskFit').review, /more market risk than your Conservative/);
  assert.equal(conservativeAllStocks.score, 70);
  assert.equal(conservativeAllStocks.grade, 'Fair');

  const growthAllBonds = assessPortfolioHealth(even(10, ['bond', 'debenture']), 'growth').portfolios[0];
  assert.match(check(growthAllBonds, 'riskFit').review, /less market risk than your Growth/);

  // 45% growth on a Conservative band (limit 40%) is within the 15-point margin: review, not concern.
  const nearEdge = [...Array.from({ length: 9 }, (_, i) => holding(`S${i}`, 'stock', 500)), ...Array.from({ length: 11 }, (_, i) => holding(`B${i}`, 'bond', 500))];
  assert.equal(check(assessPortfolioHealth(nearEdge, 'conservative').portfolios[0], 'riskFit').status, 'review');
});

test('missing data is excluded from the score and explained instead of guessed', () => {
  const noProfile = assessPortfolioHealth(even(10, ['stock', 'bond']), null).portfolios[0];
  assert.equal(check(noProfile, 'riskFit').status, 'unknown');
  assert.equal(noProfile.score, 100);
  assert.match(noProfile.note, /excludes fit with your risk profile/);

  const partlyPriced = [holding('A', 'stock', 4000), holding('B', 'stock', 2000), holding('C', 'bond', 3000, { priced: false }), holding('D', 'bond', 1000, { priced: false })];
  const result = assessPortfolioHealth(partlyPriced, 'balanced').portfolios[0];
  assert.equal(result.basis, 'recorded cost');
  assert.equal(check(result, 'pricing').status, 'review');
  assert.equal(check(result, 'concentration').measured, '40.0%');

  const unpriced = assessPortfolioHealth([holding('A', 'stock', 1000, { priced: false })], 'growth').portfolios[0];
  assert.equal(check(unpriced, 'pricing').status, 'concern');

  const unclassified = assessPortfolioHealth([holding('X', 'fund', 1000), holding('Y', 'stock', 1000)], 'balanced').portfolios[0];
  assert.equal(check(unclassified, 'riskFit').status, 'unknown');
  assert.match(check(unclassified, 'riskFit').explanation, /X has no recognised asset class/);
});

test('currencies are assessed separately and never combined', () => {
  const holdings = [...even(4, ['stock'], { currency: 'NGN' }), holding('MSFT', 'stock', 900, { currency: 'USD' })];
  const result = assessPortfolioHealth(holdings, 'growth');
  assert.deepEqual(result.portfolios.map(item => item.currency), ['NGN', 'USD']);
  assert.equal(check(result.portfolios[1], 'concentration').measured, '100.0%');
  assert.equal(check(result.portfolios[0], 'concentration').measured, '25.0%');
  assert.match(result.currencyNote, /2 currencies/);
  assert.equal(assessPortfolioHealth(even(3, ['stock']), 'growth').currencyNote, '');
});

test('closed positions, empty portfolios and zero values produce no invented score', () => {
  assert.deepEqual(assessPortfolioHealth([], 'growth').portfolios, []);
  assert.deepEqual(assessPortfolioHealth([holding('A', 'stock', 1000, { units: 0 })], 'growth').portfolios, []);
  const [zero] = assessPortfolioHealth([holding('A', 'stock', 0)], 'growth').portfolios;
  assert.equal(zero.score, null);
  assert.match(zero.note, /no positive cost or market value/);
});

test('works on valued ledger positions and the disclaimer rules out personal advice', () => {
  const positions = [
    { symbol: 'SCOM', exchange: 'NSE', currency: 'KES', asset: 'stock', units: 100, cost: 1500 },
    { symbol: 'KEBOND', exchange: 'NSE', currency: 'KES', asset: 'bond', units: 10, cost: 1000 }
  ];
  const { holdings } = valueHoldings(positions, new Map(), [{ symbol: 'SCOM', exchange: 'NSE', currency: 'KES', price: 20 }]);
  const [result] = assessPortfolioHealth(holdings, 'balanced').portfolios;
  assert.equal(result.basis, 'recorded cost');
  assert.equal(check(result, 'riskFit').measured, '60.0% growth assets');
  assert.match(healthDisclaimer, /not personal advice/);
  for (const item of result.checks) assert.doesNotMatch(item.review + item.explanation, /\b(buy|sell)\b/i);
});

test('the portfolio panel escapes holding names and explains a missing risk profile', async () => {
  const { portfolioHealthPanel } = await import('../portfolio-health.js');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const html = portfolioHealthPanel([holding('<img src=x>', 'stock', 1000)], { riskBand: null, escape: esc });
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x&gt; is 100\.0%/);
  assert.match(html, /Complete the questionnaire/);
  assert.match(html, /not personal advice/);
  assert.match(portfolioHealthPanel(even(2, ['stock']), { riskBand: null, riskBandError: true, escape: esc }), /could not be loaded/);
  assert.equal(portfolioHealthPanel([], { riskBand: 'growth', escape: esc }), '');
});
