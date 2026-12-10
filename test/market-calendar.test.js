import assert from 'node:assert/strict';
import test from 'node:test';
import { declaredDividends, watchlistCalendar } from '../market-calendar.js';

test('the calendar shows only matched upcoming declarations and maturity dates', () => {
  const declaration = {
    id: 'declared', status: 'DECLARED', symbol: 'SCOM.KE', currency: 'KES',
    exDividendDate: '2026-12-01', paymentDate: '2026-12-22T00:00:00Z', amount: 1.2
  };
  const dividends = declaredDividends([
    declaration, { ...declaration, paymentDate: '2026-12-23' },
    { ...declaration, id: 'invalid', exDividendDate: '2027-02-30', paymentDate: '' },
    { ...declaration, id: 'unqualified', symbol: 'SCOM' },
    { ...declaration, id: 'cancelled', status: 'CANCELLED' },
    { ...declaration, id: 'cancelled' },
    { ...declaration, id: 'other-currency', currency: 'USD' },
    { ...declaration, id: 'past', paymentDate: '2026-12-08' }
  ]);
  const bonds = [
    { assetId: 'saved', name: 'Saved bond', bondPricing: { maturity: '2027-02-04' } },
    { assetId: 'another', name: 'Different listing', bondPricing: { maturity: '2027-02-04' } },
    { assetId: 'matured', bondPricing: { maturity: '2026-12-08' } }
  ];
  const saved = [
    { instrument_symbol: 'SCOM.KE', instrument_currency: 'KES' },
    { instrument_id: 'saved' },
    { instrument_id: 'matured' }
  ];
  const calendar = watchlistCalendar(dividends, bonds, saved, '2026-12-09');
  assert.deepEqual(calendar.upcomingDividends.map(({ id, exDate, paymentDate }) => [id, exDate, paymentDate]),
    [['declared', '2026-12-01', '2026-12-23']]);
  assert.deepEqual(calendar.upcomingMaturities.map(({ id, maturity }) => [id, maturity]), [['saved', '2027-02-04']]);
});
