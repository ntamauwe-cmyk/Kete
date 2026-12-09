import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEcbRates, crossRates, referenceAgeDays } from '../reference-fx.js';

const fixture = `<Envelope><Cube><Cube time='2026-12-08'>
  <Cube currency='USD' rate='1.0846'/><Cube rate="0.83490" currency="GBP" />
  <Cube currency='ZAR' rate='18.8969'/><Cube currency='BAD' rate='0'/>
</Cube></Cube></Envelope>`;

test('parses dated ECB EUR reference rates without inventing missing currencies', () => {
  const snapshot = parseEcbRates(fixture);
  assert.deepEqual(snapshot, {
    date: '2026-12-08', base: 'EUR', rates: { EUR: 1, GBP: 0.83490, USD: 1.0846, ZAR: 18.8969 }
  });
  assert.throws(() => parseEcbRates('<Cube time="2026-02-30"><Cube currency="USD" rate="1.3"/></Cube>'));
  assert.throws(() => parseEcbRates('<Cube time="2026-12-08"></Cube>'));
});

test('derives USD and ZAR cross rates only from the same dated ECB publication', () => {
  const { rates } = parseEcbRates(fixture);
  assert.ok(Math.abs(crossRates(rates, 'USD').find(row => row.currency === 'ZAR').rate - (18.8969 / 1.0846)) < 1e-12);
  assert.ok(Math.abs(crossRates(rates, 'ZAR').find(row => row.currency === 'USD').rate - (1.0846 / 18.8969)) < 1e-12);
  assert.deepEqual(crossRates(rates, 'NGN'), []);
});

test('counts reference age in UTC days so weekends keep their publication date', () => {
  assert.equal(referenceAgeDays('2026-12-04', Date.parse('2026-12-06T21:32:00Z')), 2);
  assert.equal(referenceAgeDays('2026-12-08', Date.parse('2026-12-07T23:59:00Z')), -1);
});
