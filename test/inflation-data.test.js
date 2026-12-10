import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/inflation.js';
import { latestAnnualChange, observedPurchasingPower, parseWorldBankCpi } from '../inflation-data.js';

const row = (year, value, country = 'NGA', id = 'FP.CPI.TOTL') => ({ indicator: { id }, countryiso3code: country, date: String(year), value });
const body = rows => [{ page: 1, lastupdated: '2026-11-11' }, rows];
const nigeria = body([row(2025, 860.323721691846), row(2024, 699.392616339434), row(2023, 524.90536465723), row(2020, 293.1), row(2026, null)]);

test('parses the published CPI series, drops unpublished years and keeps the update date', () => {
  const series = parseWorldBankCpi(nigeria, 'NGA');
  assert.deepEqual(series.points.map(point => point.year), [2020, 2023, 2024, 2025]);
  assert.equal(series.lastUpdated, '2026-11-11');
  assert.throws(() => parseWorldBankCpi(body([row(2024, 1, 'GHA'), row(2025, 2, 'GHA')]), 'NGA'), /different series/);
  assert.throws(() => parseWorldBankCpi(body([row(2024, 1, 'NGA', 'FP.CPI.TOTL.ZG'), row(2025, 2)]), 'NGA'), /different series/);
  assert.throws(() => parseWorldBankCpi(body([row(2025, 1)]), 'NGA'), /Not enough/);
  assert.throws(() => parseWorldBankCpi(body([row(2025, 1), row(2025, 2)]), 'NGA'), /repeats/);
  assert.throws(() => parseWorldBankCpi([{ message: 'Invalid value' }], 'NGA'), /incomplete/);
});

test('observed purchasing power uses the ratio of published annual CPI', () => {
  const { points } = parseWorldBankCpi(nigeria, 'NGA');
  const change = observedPurchasingPower(points, { amount: 100000, fromYear: 2024, toYear: 2025 });
  assert.equal(change.priceChangePct.toFixed(4), (860.323721691846 / 699.392616339434 * 100 - 100).toFixed(4));
  assert.equal(Math.round(change.equivalentCost), Math.round(100000 * 860.323721691846 / 699.392616339434));
  assert.equal(Math.round(change.purchasingPower), Math.round(100000 * 699.392616339434 / 860.323721691846));
  assert.equal(change.annualPct.toFixed(6), change.priceChangePct.toFixed(6));
  const fiveYear = observedPurchasingPower(points, { amount: 1, fromYear: 2020, toYear: 2025 });
  assert.ok(Math.abs((1 + fiveYear.annualPct / 100) ** 5 - 860.323721691846 / 293.1) < 1e-9);
  assert.throws(() => observedPurchasingPower(points, { amount: 1, fromYear: 2021, toYear: 2025 }), /published CPI/);
  assert.throws(() => observedPurchasingPower(points, { amount: 1, fromYear: 2025, toYear: 2024 }), /after the start/);
  assert.throws(() => observedPurchasingPower(points, { amount: 0, fromYear: 2024, toYear: 2025 }), /positive amount/);
  assert.deepEqual(latestAnnualChange(points).year, 2025);
  assert.equal(latestAnnualChange([{ year: 2020, value: 100 }, { year: 2025, value: 150 }]), null, 'no annual rate across a gap');
});

function response() {
  const res = { headers: {} };
  res.status = code => { res.statusCode = code; return res; };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; return res; };
  res.end = text => { res.body = JSON.parse(text); };
  return res;
}

test('the route fetches the matching country over HTTPS, caches publicly and fails closed', async () => {
  const urls = [];
  const ok = async url => { urls.push(url); return new Response(JSON.stringify(nigeria)); };
  const res = response();
  await handler({ method: 'GET', query: { currency: 'ngn' } }, res, ok);
  assert.equal(res.statusCode, 200);
  assert.match(urls[0], /^https:\/\/api\.worldbank\.org\/v2\/country\/NGA\/indicator\/FP\.CPI\.TOTL\?format=json&date=2000:\d{4}&per_page=100$/);
  assert.equal(res.body.currency, 'NGN');
  assert.equal(res.body.countryName, 'Nigeria');
  assert.match(res.body.source, /World Bank.*CC BY 4\.0/);
  assert.match(res.headers['cache-control'], /^public, s-maxage=86400/);

  for (const [query, status] of [[{ currency: 'EUR' }, 400], [{}, 400]]) {
    const bad = response();
    await handler({ method: 'GET', query }, bad, ok);
    assert.equal(bad.statusCode, status);
  }
  let attempts = 0;
  const flaky = async () => (++attempts === 1 ? new Response('busy', { status: 503 }) : new Response(JSON.stringify(nigeria)));
  const retried = response();
  await handler({ method: 'GET', query: { currency: 'NGN' } }, retried, flaky);
  assert.equal(retried.statusCode, 200);
  assert.equal(attempts, 2);

  const post = response();
  await handler({ method: 'POST', query: { currency: 'NGN' } }, post, ok);
  assert.equal(post.statusCode, 405);

  for (const failing of [
    async () => new Response('{}', { status: 503 }),
    async () => new Response('not json'),
    async () => new Response(JSON.stringify(body([row(2024, 1, 'GHA'), row(2025, 2, 'GHA')]))),
    async () => new Response(JSON.stringify(body([row(2999, 1), row(3000, 2)]))),
    async () => { throw new Error('offline'); }
  ]) {
    const res2 = response();
    await handler({ method: 'GET', query: { currency: 'NGN' } }, res2, failing);
    assert.equal(res2.statusCode, 502);
    assert.equal(res2.headers['cache-control'], 'no-store');
    assert.match(res2.body.error, /Nigeria could not be loaded/);
  }
});
