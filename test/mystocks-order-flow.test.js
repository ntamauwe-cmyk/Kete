import assert from 'node:assert/strict';
import test from 'node:test';
import handler from '../api/mystocks-sandbox.js';

test('preserves sell eligibility and recovers a lost buy response by its reference without another write', async t => {
  const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test' };
  const old = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const owner = '12345678-1234-1234-1234-123456789012';
  const account = 'usr_quote_test';
  let order;
  let writes = 0;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: owner, email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json([{ user_id: owner }]);
    if (url.pathname === '/rest/v1/rpc/kete_session_device_status') return Response.json({ status: 'verified', device_id: 'device-one' });
    const route = url.pathname.replace('/api/sandbox/v1/partner', '');
    if (route === '/users') return Response.json({ accounts: [
      { subAccountId: account, externalId: 'kete-sandbox-' + owner, status: 'ACTIVE' }
    ] });
    if (route === '/quote/ABG.ZA') {
      assert.equal(url.searchParams.get('subAccountId'), account);
      return Response.json({
        quoteId: 'quote_one', symbol: 'ABG.ZA', quoteExpiresAt: new Date(Date.now() + 60000).toISOString(),
        sufficientFunds: url.searchParams.get('type') === 'BUY', sufficientHoldings: false,
        units: 1, totalCost: 20, estimatedProceeds: 19
      });
    }
    if (route === '/users/' + account + '/trade') {
      writes++;
      const body = JSON.parse(options.body);
      assert.equal(options.headers['Idempotency-Key'], body.clientOrderId);
      order = { clientOrderId: body.clientOrderId, orderId: 'order_one', symbol: body.symbol, canonicalStatus: 'FILLED' };
      throw new Error('Lost broker response');
    }
    if (route === '/users/' + account + '/orders') {
      assert.equal(options.method, 'GET');
      return Response.json({ orders: order ? [{ orderId: 'different_order' }, order] : [] });
    }
    throw new Error('Unexpected request');
  });
  async function call(body) {
    const result = { setHeader() {}, status(code) { this.code = code; return this; }, end(data) { this.body = JSON.parse(data); } };
    await handler({ method: 'POST', headers: { authorization: 'Bearer test-token' }, body }, result);
    return result;
  }
  const sell = await call({ action: 'quote', symbol: 'ABG.ZA', side: 'SELL', units: 1 });
  assert.equal(sell.body.heldUnits, 1);
  assert.equal(sell.body.enough, false);
  assert.equal(sell.body.confirmation, null);
  const buy = await call({ action: 'quote', symbol: 'ABG.ZA', side: 'BUY', units: 1 });
  const result = await call({ action: 'submit', confirmation: buy.body.confirmation });
  assert.equal(result.body.order.execution, 'FILLED');
  assert.equal(result.body.order.reference, buy.body.reference);
  const lookup = await call({ action: 'lookup', reference: buy.body.reference, symbol: 'ABG.ZA' });
  assert.equal(lookup.body.order.id, 'order_one');
  assert.equal(writes, 1);
});
