import assert from 'node:assert/strict';
import test from 'node:test';
import { executionHandoff, growthShare, modelPlans, planGaps, planLimits, planSuitability, plansMatchHealthLimits } from '../model-allocations.js';

const h = (asset, value, { currency = 'NGN', priced = true, units = 1 } = {}) => ({ symbol: asset.toUpperCase(), asset, currency, units, cost: value, marketValue: priced ? value : null });

test('plans add to 100%, rise in growth share and sit inside the health check’s risk ranges', () => {
  assert.ok(plansMatchHealthLimits());
  const shares = ['conservative', 'balanced', 'growth'].map(key => growthShare(modelPlans[key].mix));
  assert.deepEqual(shares, [25, 55, 80]);
  for (const plan of Object.values(modelPlans)) assert.doesNotMatch(plan.why + plan.name, /\b[A-Z]{3,}\b/, 'no tickers');
  assert.match(planLimits, /not personal advice/);
});

test('suitability requires a profile and acknowledgement for riskier plans', () => {
  assert.equal(planSuitability('balanced', null).status, 'needs_profile');
  assert.equal(planSuitability('balanced', 'balanced').status, 'matches');
  assert.equal(planSuitability('conservative', 'growth').status, 'lower_risk');
  const risky = planSuitability('growth', 'conservative');
  assert.equal(risky.status, 'higher_risk');
  assert.equal(risky.requiresAcknowledgement, true);
  assert.equal(planSuitability('growth', 'balanced').requiresAcknowledgement, true);
  assert.throws(() => planSuitability('crypto', 'growth'), /Unknown plan/);
});

test('gaps are amounts per asset class in the portfolio’s own currency', () => {
  const holdings = [h('stock', 80000), h('bond', 20000), h('etf', 900, { currency: 'USD' })];
  const gaps = planGaps(holdings, 'balanced', 'NGN');
  assert.equal(gaps.basis, 'market value');
  assert.equal(gaps.total, 100000);
  const line = asset => gaps.lines.find(row => row.asset === asset);
  assert.deepEqual([line('stock').currentPct, line('stock').targetPct, line('stock').difference], [80, 15, -65000]);
  assert.equal(line('etf').difference, 40000);
  assert.equal(line('bond').difference, 10000);
  assert.equal(line('debenture').difference, 15000);
  assert.equal(gaps.lines.reduce((sum, row) => sum + row.difference, 0), 0, 'moves balance out');
});

test('falls back to recorded cost, reports unclassified holdings and refuses empty portfolios', () => {
  const partly = planGaps([h('stock', 600), h('bond', 400, { priced: false })], 'growth', 'NGN');
  assert.equal(partly.basis, 'recorded cost');
  const unclassified = planGaps([h('stock', 750), h('fund', 250)], 'growth', 'NGN');
  assert.equal(unclassified.unclassifiedPct, 25);
  assert.equal(planGaps([], 'growth', 'NGN'), null);
  assert.equal(planGaps([h('stock', 1000, { units: 0 })], 'growth', 'NGN'), null);
  assert.equal(planGaps([h('stock', 1000)], 'growth', 'USD'), null);
});

test('one-step execution stays gated until a provider approves basket orders', () => {
  assert.equal(executionHandoff.available, false);
  assert.match(executionHandoff.message, /provider to approve basket orders/);
});

test('investors without holdings can still plan a first deposit in a supported currency', async () => {
  const { mountModelPlans } = await import('../model-allocations.js');
  const host = { innerHTML: '', replaced: 0, replaceChildren() { this.replaced++; this.innerHTML = ''; }, querySelector: () => null };
  mountModelPlans(host, { holdings: [], riskBand: 'balanced', escape: v => String(v), money: String });
  assert.equal(host.replaced, 1, 'without a contribution helper or holdings the panel stays empty');
  let rendered = '';
  const fake = { set innerHTML(v) { rendered = v; }, get innerHTML() { return rendered; }, replaceChildren() {}, querySelector() { throw new Error('stop after markup'); } };
  assert.throws(() => mountModelPlans(fake, { holdings: [], riskBand: 'balanced', escape: v => String(v), money: String, contribution: () => '', currencyOptions: ['NGN', 'USD', 'KES'], preferredCurrency: 'USD' }), /stop after markup/);
  assert.match(rendered, /no recorded holdings yet/);
  assert.ok(rendered.indexOf('<option>USD</option>') < rendered.indexOf('<option>NGN</option>'), 'preferred currency first');
  assert.doesNotMatch(rendered, /<option>EUR<\/option>/);
});
