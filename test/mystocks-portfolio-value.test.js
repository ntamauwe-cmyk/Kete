import assert from 'node:assert/strict';
import test from 'node:test';
import { reconcileMyStocksValue } from '../mystocks-portfolio-value.js';
import handler from '../api/mystocks-sandbox.js';

const holding = (valueUsd, options) => ({ valueUsd, valued: true, stale: false, ...options });
const summary = { walletBalance: 100, portfolioValue: 50, totalValue: 150 };

test('reconciles the provider total from verified cash and USD holdings', () => {
  const result = reconcileMyStocksValue([holding(15.125), holding(34.875)], 100, summary);
  assert.equal(result.state, 'matched');
  assert.equal(result.holdingsValue, 50);
  assert.equal(result.calculatedTotal, 150);
  assert.equal(result.reportedTotal, 150);
});

test('reconciles a wallet with no holdings and accepts a real zero balance', () => {
  const result = reconcileMyStocksValue([], 0, { walletBalance: 0, portfolioValue: 0, totalValue: 0 });
  assert.equal(result.state, 'matched');
  assert.equal(result.calculatedTotal, 0);
  assert.deepEqual(result.allocation, []);
});

test('allocates the reconciled account value across cash and known or unclassified holdings', () => {
  const result = reconcileMyStocksValue([
    holding(20, { assetType: 'STOCK' }), holding(10, { assetType: 'ETF' }),
    holding(5, { assetType: 'BOND' }), holding(5, { assetType: 'DEBENTURE' }), holding(10)
  ], 100, summary);
  assert.equal(result.allocation[0].asset, 'Cash');
  assert.deepEqual(result.allocation.map(row => [row.asset, row.valueUsd]), [
    ['Cash', 100], ['Stocks', 20], ['ETFs', 10], ['Unclassified holdings', 10], ['Bonds', 5], ['Debentures', 5]
  ]);
  assert.ok(Math.abs(result.allocation.reduce((sum, row) => sum + row.percent, 0) - 100) < 0.00001);
  assert.deepEqual(reconcileMyStocksValue([holding(51)], 100, summary).allocation, []);
});

test('holds back a complete total when the source lacks valuations or cash', () => {
  assert.equal(reconcileMyStocksValue([holding(50, { valued: false })], 100, summary).calculatedTotal, null);
  assert.equal(reconcileMyStocksValue([holding(null)], 100, summary).state, 'incomplete');
  assert.equal(reconcileMyStocksValue([holding(false)], 100, summary).state, 'incomplete');
  assert.equal(reconcileMyStocksValue([holding(50)], null, summary).calculatedTotal, null);
  assert.equal(reconcileMyStocksValue([holding(50)], 100, undefined).state, 'incomplete');
});

test('distinguishes a discrepancy and keeps the two totals available for review', () => {
  const result = reconcileMyStocksValue([holding(51)], 100, summary);
  assert.equal(result.state, 'difference');
  assert.equal(result.calculatedTotal, 151);
  assert.equal(result.reportedTotal, 150);
  assert.equal(reconcileMyStocksValue([holding(50)], 100, { ...summary, walletBalance: 99 }).state, 'difference');
});

test('accepts numeric provider strings and counts stale marks separately', () => {
  const result = reconcileMyStocksValue([holding(50, { stale: true })], 100, {
    walletBalance: '100.00', portfolioValue: '50.00', totalValue: '150.00'
  });
  assert.equal(result.state, 'matched');
  assert.equal(result.staleHoldings, 1);
});

test('the protected snapshot returns the reconciled value for its own test sub-account', async t => {
  const userId = '12345678-1234-1234-1234-123456789012';
  const externalId = 'kete-sandbox-' + userId;
  const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test' };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const broker = '/api/sandbox/v1/partner';
  t.mock.method(globalThis, 'fetch', async (input, request) => {
    const url = new URL(input);
    switch (url.pathname) {
      case '/auth/v1/user': return Response.json({ id: userId, email_confirmed_at: '2026-12-01T00:00:00Z' });
      case '/rest/v1/kete_admins': return Response.json([{ user_id: userId }]);
      case broker + '/users':
        assert.equal(url.searchParams.get('externalId'), externalId);
        return Response.json({ accounts: [{ externalId, subAccountId: 'usr_test' }] });
      case broker + '/users/usr_test/buying-power':
        assert.equal(request.method, 'GET');
        return Response.json({
          cashBalanceUsd: 100, buyingPowerUsd: 80, unsettledUsd: 20,
          withdrawableUsd: 80, pendingBuyEscrowUsd: 20,
          settlements: [{ symbol: 'TEST', exchange: 'NSE', amountUsd: 20, settlesOn: '2026-12-10', orderId: 'test-order' }]
        });
      case broker + '/users/usr_test/portfolio':
        return Response.json({ summary, holdings: [{ symbol: 'TEST', currentValue: 50, units: 2 }] });
      case broker + '/users/usr_test/orders':
        return Response.json({ orders: [] });
      case broker + '/users/usr_test/portfolio/performance':
        assert.equal(url.searchParams.get('period'), 'ALL');
        return Response.json({
          baseCurrency: 'USD', timeframe: '1D', period: 'ALL', cashFlowAdjusted: true, calculation: 'DAILY_MODIFIED_DIETZ_LINKED_TWR',
          summary: { startEquity: 80, endEquity: 150, netCashFlow: 50, totalPnl: 20, totalReturn: 0.2 },
          points: [
            { timestamp: '2026-12-07T22:00:00Z', equity: 80, cumulativeReturn: 0 },
            { timestamp: '2026-12-08T22:00:00Z', equity: 150, netCashFlow: 50, dailyPnl: 20, dailyReturn: null, cumulativeReturn: 0.2 }
          ]
        });
      default: throw new Error('Unexpected URL');
    }
  });
  const response = {
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    end(value) { this.body = JSON.parse(value); }
  };
  await handler({
    method: 'POST', headers: { authorization: 'Bearer test-session' }, body: { action: 'snapshot' }
  }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.equal(response.body.valuation.calculatedTotal, 150);
  assert.equal(response.body.valuation.state, 'matched');
  assert.equal(response.body.balances.buyingPower, 80);
  assert.equal(response.body.balances.withdrawable, 80);
  assert.equal(response.body.balances.pendingBuyEscrow, 20);
  assert.deepEqual(response.body.balances.settlements, [{ symbol: 'TEST', exchange: 'NSE', amount: 20, settlesOn: '2026-12-10' }]);
  assert.equal(response.body.performance.daily.pnl, 20);
  assert.equal(response.body.performance.daily.cashFlow, 50);
  assert.equal(response.body.performance.overall.returnPercent, 20);
  assert.equal(response.body.performance.history.at(-1).returnPercent, 20);
});
