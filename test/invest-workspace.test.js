import assert from 'node:assert/strict';
import test from 'node:test';
import { accountMarkup, modeNotice, serviceNotice, ticketMarkup } from '../invest-workspace.js';

const base = {
  mode: 'sandbox', checkedAt: '2026-12-11T10:00:00Z',
  account: { status: 'active', kyc: 'NONE' },
  balances: { cash: 1000, buyingPower: 1000, unsettled: 0, pendingBuyEscrow: 0 },
  holdings: [], orders: []
};

test('trading stays closed until MyStocks reports the identity verified', () => {
  const html = accountMarkup(base);
  assert.match(html, /needs your identity verified/);
  assert.doesNotMatch(html, /data-invest-quote/);
  assert.match(accountMarkup({ ...base, account: { status: 'active', kyc: 'VERIFIED' } }), /data-invest-quote/);
});

test('virtual funds and the test notice appear only in the sandbox', () => {
  assert.match(accountMarkup(base), /Add \$1,000 virtual funds/);
  assert.match(modeNotice('sandbox'), /virtual money/);
  const live = accountMarkup({ ...base, mode: 'live' });
  assert.doesNotMatch(live, /virtual/i);
  assert.equal(modeNotice('live'), '');
});

test('only waiting orders can be cancelled, and provider text is escaped', () => {
  const html = accountMarkup({ ...base, orders: [
    { id: 'ord_wait', side: 'BUY', symbol: 'SCOM.KE', units: 1, filled: 0, execution: 'WORKING', total: 10 },
    { id: 'ord_done', side: 'SELL', symbol: '<b>X</b>', units: 1, filled: 1, execution: 'FILLED', total: 9 }
  ] });
  assert.match(html, /data-invest-cancel="ord_wait"/);
  assert.doesNotMatch(html, /data-invest-cancel="ord_done"/);
  assert.match(html, /&lt;b&gt;X&lt;\/b&gt;/);
  assert.match(serviceNotice({ state: 'paused', message: '<i>down</i>' }), /&lt;i&gt;down/);
  assert.equal(serviceNotice({ state: 'operational' }), '');
});

test('a quote without MyStocks approval offers no confirm button', () => {
  const quote = { side: 'BUY', units: 2, symbol: 'SCOM.KE', unitPrice: 16.5, currency: 'KES', feeUsd: 0.1, amountUsd: 0.36, asOf: '2026-12-11T09:45:00Z', expiresAt: Date.now() + 60000 };
  assert.match(ticketMarkup({ ...quote, confirmation: 'token' }), /Confirm buy order/);
  const refused = ticketMarkup({ ...quote, confirmation: null });
  assert.doesNotMatch(refused, /Confirm/);
  assert.match(refused, /buying power does not cover/);
});
