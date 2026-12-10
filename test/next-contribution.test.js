import assert from 'node:assert/strict';
import test from 'node:test';
import { contributionLimits, contributionMarkup, goalContext, splitContribution } from '../next-contribution.js';

const h = (asset, value, currency = 'NGN') => ({ symbol: asset.toUpperCase(), asset, currency, units: 1, cost: value, marketValue: value });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (value, currency) => `${currency} ${value.toFixed(2)}`;
const sum = lines => Math.round(lines.reduce((total, line) => total + line.amount, 0) * 100) / 100;

test('new money goes only to underweight classes and adds up exactly', () => {
  const holdings = [h('stock', 80000), h('bond', 20000)];
  const split = splitContribution(holdings, 'balanced', 'NGN', 50000);
  const by = asset => split.lines.find(line => line.asset === asset);
  assert.equal(by('stock').amount, 0, 'an overweight class receives nothing');
  assert.equal(sum(split.lines), 50000);
  assert.ok(by('etf').amount > by('debenture').amount);
  for (const line of split.lines) assert.ok(line.amount >= 0);
  assert.ok(by('etf').afterPct > 0 && by('etf').afterPct <= 40, 'moves toward the plan without overshooting');
});

test('a large contribution lands close to the plan; an empty portfolio follows the plan exactly', () => {
  const big = splitContribution([h('stock', 1000)], 'conservative', 'NGN', 10_000_000);
  for (const line of big.lines) {
    const target = { etf: 20, stock: 5, bond: 55, debenture: 20 }[line.asset];
    assert.ok(Math.abs(line.afterPct - target) < 0.1, `${line.asset} ${line.afterPct}`);
  }
  const fresh = splitContribution([], 'growth', 'USD', 1000);
  assert.equal(fresh.basis, 'no current holdings');
  assert.deepEqual(fresh.lines.map(line => line.amount), [550, 250, 150, 50]);
  const odd = splitContribution([h('etf', 333)], 'balanced', 'NGN', 100.01);
  assert.equal(sum(odd.lines), 100.01, 'rounding is absorbed');
  assert.throws(() => splitContribution([], 'balanced', 'NGN', 0), /positive amount/);
  assert.throws(() => splitContribution([], 'unknown', 'NGN', 10), /Unknown plan/);
});

test('goal horizons in the same currency add neutral context', () => {
  const goals = [
    { kind: 'emergency', title: 'Rainy day', currency: 'NGN', target_amount: 500000, saved_amount: 100000, target_date: '2027-06-01' },
    { kind: 'home', title: 'Flat deposit', currency: 'NGN', target_amount: 3000000, saved_amount: 0, target_date: '2027-12-01' },
    { kind: 'retirement', title: 'Pension', currency: 'NGN', target_amount: 1e8, saved_amount: 0, target_date: '2050-01-01' },
    { kind: 'education', title: 'School', currency: 'USD', target_amount: 1000, saved_amount: 0, target_date: '2027-01-01' },
    { kind: 'relocation', title: 'Done', currency: 'NGN', target_amount: 100, saved_amount: 100, target_date: '2027-01-01' }
  ];
  const notes = goalContext(goals, 'NGN', '2026-12-10');
  assert.deepEqual(notes.map(note => note.kind), ['emergency', 'short_horizon']);
  assert.match(notes[0].text, /20% funded/);
  assert.match(notes[1].text, /due in 12 months/);
  assert.deepEqual(goalContext([], 'NGN', '2026-12-10'), []);
});

test('markup names asset classes only, escapes goal titles and carries the limits', () => {
  const html = contributionMarkup({ planKey: 'balanced', currency: 'NGN', amount: 50000, holdings: [h('stock', 80000)], money, escape: esc, today: '2026-12-10',
    goals: [{ kind: 'home', title: '<b>Flat</b>', currency: 'NGN', target_amount: 10, saved_amount: 0, target_date: '2027-03-01' }] });
  assert.match(html, /Where NGN 50000\.00 could go/);
  assert.doesNotMatch(html, /<b>Flat/);
  assert.match(html, /&lt;b&gt;Flat/);
  assert.match(html, /not personal advice/);
  assert.match(contributionLimits, /differ by country/);
  assert.match(contributionMarkup({ planKey: 'balanced', currency: 'NGN', amount: -5, holdings: [], goals: [], money, escape: esc }), /positive amount/);
});
