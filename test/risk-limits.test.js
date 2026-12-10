import assert from 'node:assert/strict';
import test from 'node:test';
import { bandDefaults, checkLimits, defaultLimits, limitAlertMarkup, validateLimits } from '../risk-limits.js';
import { healthLimits } from '../portfolio-health.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const h = (symbol, asset, value, { currency = 'NGN', priced = true, units = 1 } = {}) => ({ symbol, asset, currency, units, cost: value, marketValue: priced ? value : null });

test('suggested limits follow the risk band and stay inside the health check’s growth ranges', () => {
  for (const [band, limits] of Object.entries(bandDefaults)) assert.ok(limits.max_growth_pct <= healthLimits.growthShare[band][1]);
  assert.deepEqual(defaultLimits('conservative'), { max_holding_pct: 15, max_growth_pct: 40, min_holdings: 8, alerts_enabled: true });
  assert.deepEqual(defaultLimits(null), { ...bandDefaults.balanced, alerts_enabled: true });
});

test('limits are validated before saving', () => {
  assert.deepEqual(validateLimits({ max_holding_pct: '22.456', max_growth_pct: '60', min_holdings: '5', alerts_enabled: 'on' }),
    { max_holding_pct: 22.46, max_growth_pct: 60, min_holdings: 5, alerts_enabled: true });
  assert.equal(validateLimits({ max_holding_pct: 20, max_growth_pct: 60, min_holdings: 5 }).alerts_enabled, false, 'an unticked box turns alerts off');
  for (const bad of [{ max_holding_pct: 4 }, { max_holding_pct: 'x' }, { max_growth_pct: 101 }, { min_holdings: 2.5 }, { min_holdings: 0 }, { min_holdings: 51 }]) {
    assert.throws(() => validateLimits({ max_holding_pct: 20, max_growth_pct: 60, min_holdings: 5, ...bad }), RangeError);
  }
});

test('breaches are reported per currency for each limit', () => {
  const holdings = [h('DANGCEM', 'stock', 600), h('MTNN', 'stock', 200), h('FGN', 'bond', 200), h('VOO', 'etf', 100, { currency: 'USD' })];
  const results = checkLimits(holdings, { max_holding_pct: 30, max_growth_pct: 70, min_holdings: 2 });
  const ngn = results.find(r => r.currency === 'NGN');
  assert.deepEqual(ngn.breaches.map(b => b.limit), ['max_holding_pct', 'max_growth_pct']);
  assert.match(ngn.breaches[0].text, /DANGCEM is 60\.0% of your NGN holdings, above your 30% limit/);
  assert.match(ngn.breaches[1].text, /80\.0%.*above your 70% limit/);
  const usd = results.find(r => r.currency === 'USD');
  assert.deepEqual(usd.breaches.map(b => b.limit), ['max_holding_pct', 'max_growth_pct', 'min_holdings']);
  assert.deepEqual(checkLimits(holdings, { max_holding_pct: 100, max_growth_pct: 100, min_holdings: 1 }).flatMap(r => r.breaches), []);
});

test('limits use recorded cost when prices are incomplete and skip empty positions', () => {
  const [result] = checkLimits([h('A', 'stock', 900, { priced: false }), h('B', 'bond', 100)], { max_holding_pct: 50, max_growth_pct: 100, min_holdings: 1 });
  assert.equal(result.basis, 'recorded cost');
  assert.match(result.breaches[0].text, /A is 90\.0%/);
  assert.deepEqual(checkLimits([h('A', 'stock', 900, { units: 0 })], defaultLimits('growth')), []);
  assert.deepEqual(checkLimits([h('A', 'stock', 0)], defaultLimits('growth')), []);
});

test('in-app alert appears only for saved limits with alerts on, and escapes holding names', () => {
  const holdings = [h('<img src=x onerror=alert(1)>', 'stock', 1000)];
  const limits = { max_holding_pct: 20, max_growth_pct: 50, min_holdings: 3, alerts_enabled: true };
  const html = limitAlertMarkup(holdings, limits, { escape: esc });
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; is 100\.0%/);
  assert.match(html, /only in the app/);
  assert.equal(limitAlertMarkup(holdings, { ...limits, alerts_enabled: false }, { escape: esc }), '');
  assert.equal(limitAlertMarkup(holdings, null, { escape: esc }), '');
  assert.equal(limitAlertMarkup([h('A', 'stock', 10), h('B', 'stock', 10), h('C', 'bond', 10)], { max_holding_pct: 50, max_growth_pct: 100, min_holdings: 1, alerts_enabled: true }, { escape: esc }), '');
});
