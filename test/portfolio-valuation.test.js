import assert from 'node:assert/strict';
import test from 'node:test';
import { valueHoldings } from '../portfolio-valuation.js';

const stock = { symbol: 'ACME.NG', asset: 'stock', currency: 'NGN', exchange: 'NGX', units: 5, cost: 500 };
const fund = { symbol: 'FUND.NG', asset: 'etf', currency: 'NGN', exchange: 'XNSA', units: 10, cost: 500 };
const usdStock = { ...stock, exchange: 'NYSE', currency: 'USD' };
const stockQuote = { symbol: stock.symbol, currency: 'NGN', exchange: 'NGX', price: 120, previousClose: 100 };
const fundQuote = { symbol: fund.symbol, currency: 'NGN', exchangeMic: 'XNSA', price: 40, previousClose: 50 };

test('portfolio values and P/L are calculated independently by currency', () => {
  const usdQuote = { symbol: usdStock.symbol, currency: 'USD', exchange: 'NYSE', price: 150, previousClose: 100 };
  const { holdings, currencies } = valueHoldings([stock, fund, usdStock], new Map([['NGN', 250]]), [stockQuote, fundQuote, usdQuote]);
  assert.deepEqual(holdings.map(row => row.marketValue), [600, 400, 750]);
  assert.deepEqual(holdings.map(row => row.gainPct), [20, -20, 50]);
  assert.deepEqual(holdings.map(row => row.sessionPct), [20, -20, 50]);
  assert.deepEqual(currencies.map(row => row.marketValue), [1000, 750]);
  assert.deepEqual(currencies.map(row => row.sessionResult), [0, 250]);
  assert.deepEqual(currencies.map(row => row.overallResult), [250, 250]);
  assert.deepEqual(currencies[0].allocation, [{ asset: 'stock', pct: 60 }, { asset: 'etf', pct: 40 }]);
});

test('missing or mismatched prices cannot create a complete portfolio total', () => {
  const wrongExchange = { ...fundQuote, exchangeMic: 'XNYS' };
  const wrongCurrency = { ...fundQuote, currency: 'USD' };
  const { holdings, currencies: [total] } = valueHoldings([stock, fund], new Map(), [stockQuote, wrongExchange, wrongCurrency]);
  assert.equal(holdings[0].marketValue, 600);
  assert.equal(holdings[1].marketValue, null);
  assert.deepEqual([total.count, total.priced], [2, 1]);
  assert.equal(total.marketValue, null);
  assert.equal(total.overallResult, null);
  assert.equal(total.sessionResult, null);
  assert.equal(total.allocationBasis, 'recorded cost');
  assert.deepEqual(total.allocation, [{ asset: 'stock', pct: 50 }, { asset: 'etf', pct: 50 }]);
});

test('no prior close leaves the session return unknown while valuing the position', () => {
  const { holdings: [holding], currencies: [total] } = valueHoldings([stock], new Map(), [{ ...stockQuote, previousClose: null }]);
  assert.equal(holding.gain, 100);
  assert.equal(holding.sessionPct, null);
  assert.equal(total.marketValue, 600);
  assert.equal(total.sessionPct, null);
});

test('closed positions retain realized P/L and an empty portfolio stays empty', () => {
  const { currencies: [closed] } = valueHoldings([], new Map([['NGN', -75]]), []);
  assert.equal(closed.marketValue, 0);
  assert.equal(closed.overallResult, -75);
  assert.equal(closed.sessionResult, null);
  assert.deepEqual(valueHoldings([], new Map(), []), { holdings: [], currencies: [] });
});
