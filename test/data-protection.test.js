// Checklist 1.I.3: encryption in transit, key custody and what may reach a browser or a shared cache.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import { findExposures, insecureUrls, serverOnlyEnv } from '../data-protection.js';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const rootModules = async () => (await readdir(root)).filter(name => /\.(js|mjs|html|css)$/.test(name) && !['vite.config.js', 'data-protection.js'].includes(name));
const apiRoutes = async () => (await readdir(new URL('api/', root))).filter(name => name.endsWith('.js'));

test('exposure rules catch server credentials and plain HTTP but allow the public key and loopback defaults', () => {
  assert.deepEqual(findExposures('const k = "sb_publishable_b5pomcdm-Jl8CtQUQDWPww_cd2wKfDq"'), []);
  assert.deepEqual(findExposures('key=sk_sandbox_abcdef123456'), ['MyStocks secret key']);
  assert.deepEqual(findExposures('ALPACA_PAPER_SECRET_KEY'), ['server variable ALPACA_PAPER_SECRET_KEY']);
  assert.deepEqual(findExposures('PKABCDEFGHIJKLMNOPQR'), ['Alpaca key ID']);
  assert.deepEqual(findExposures('-----BEGIN RSA PRIVATE KEY-----'), ['private key block']);
  assert.deepEqual(insecureUrls('a http://example.com/x b http://localhost:9999 c http://www.w3.org/2000/svg'), ['http://example.com/x']);
});

test('browser modules never name server-only credentials, contain secrets or connect over plain HTTP', async () => {
  for (const name of await rootModules()) {
    const text = await read(name);
    assert.deepEqual(findExposures(text), [], `${name} exposes a server credential`);
    assert.deepEqual(insecureUrls(text), [], `${name} uses plain HTTP`);
  }
});

test('server routes read credentials only from the environment and call providers over HTTPS', async () => {
  for (const name of await apiRoutes()) {
    const text = await read(`api/${name}`);
    assert.deepEqual(findExposures(text).filter(issue => !issue.startsWith('server variable')), [], `${name} contains a literal credential`);
    assert.deepEqual(insecureUrls(text), [], `${name} uses plain HTTP`);
  }
  const used = new Set();
  for (const name of await apiRoutes()) for (const m of (await read(`api/${name}`)).matchAll(/process\.env\.([A-Z_]+)/g)) used.add(m[1]);
  const secretLike = [...used].filter(name => /KEY|SECRET|TOKEN|PASSWORD|USER_ID|USER_AGENT/.test(name));
  assert.deepEqual(secretLike.filter(name => !serverOnlyEnv.includes(name)), [], 'new server credentials must be registered in data-protection.js');
  assert.ok(secretLike.every(name => !name.startsWith('VITE_')), 'VITE_ variables are shipped to browsers');
});

test('response headers force HTTPS upgrades, block framing and restrict where the browser may connect', async () => {
  const config = JSON.parse(await read('vercel.json'));
  const headers = Object.fromEntries(config.headers.find(rule => rule.source === '/(.*)').headers.map(h => [h.key, h.value]));
  const csp = Object.fromEntries(headers['Content-Security-Policy'].split(';').map(part => part.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
  assert.ok('upgrade-insecure-requests' in csp);
  assert.deepEqual(csp['frame-ancestors'], ["'none'"]);
  assert.deepEqual(csp['object-src'], ["'none'"]);
  assert.deepEqual(csp['script-src'], ["'self'"], 'scripts load only from Kete, which protects the session stored in the browser');
  assert.ok(csp['connect-src'].every(source => source === "'self'" || source.startsWith('https://')));
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
});

function response() {
  const res = { statusCode: 200, headers: {} };
  res.setHeader = (key, value) => { res.headers[key.toLowerCase()] = value; return res; };
  res.getHeader = key => res.headers[key.toLowerCase()];
  res.status = code => { res.statusCode = code; return res; };
  res.json = body => { res.body = body; return res; };
  res.send = body => { res.body = body; return res; };
  res.end = body => { res.body = body; return res; };
  return res;
}

test('signed-in and administrator routes refuse unauthenticated requests and are never stored by shared caches', async t => {
  const env = { ...process.env };
  t.after(() => { process.env = env; });
  Object.assign(process.env, { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets', MYSTOCKS_SANDBOX_API_KEY: 'sk_sandbox_test_only_value', ALPACA_PAPER_KEY_ID: 'x', ALPACA_PAPER_SECRET_KEY: 'y' });
  const outbound = [];
  t.mock.method(globalThis, 'fetch', async url => { outbound.push(String(url)); return Response.json({ message: 'no session' }, { status: 401 }); });
  const cases = [
    ['alpaca-orders.js', { method: 'GET', query: {} }],
    ['alpaca-paper.js', { method: 'GET', query: {} }],
    ['chart-history.js', { method: 'GET', query: { symbol: 'SCOM', exchange: 'NSE', period: '1M' } }],
    ['checklist.js', { method: 'GET', query: {} }],
    ['mystocks-research.js', { method: 'GET', query: { symbol: 'SCOM' } }],
    ['mystocks-sandbox.js', { method: 'POST', query: {}, body: { action: 'submit' } }],
    ['sec-research.js', { method: 'GET', query: { ticker: 'MSFT' } }]
  ];
  for (const [name, req] of cases) {
    const { default: handler } = await import(`../api/${name}`);
    const res = response();
    await handler({ headers: {}, url: `/api/${name}`, ...req }, res);
    assert.ok(res.statusCode >= 400, `${name} answered ${res.statusCode} without a session`);
    assert.match(String(res.getHeader('cache-control')), /no-store/, `${name} must not be cached`);
    assert.doesNotMatch(String(res.getHeader('cache-control')), /public|s-maxage/, `${name} must not use a shared cache`);
    assert.doesNotMatch(JSON.stringify(res.body ?? ''), /sk_sandbox_|ALPACA_PAPER/, `${name} leaked configuration`);
  }
  assert.ok(outbound.every(url => url.startsWith('https://')), 'every outbound call uses HTTPS');
  assert.ok(outbound.every(url => !/alpaca\.markets|mystocks\.africa|sec\.gov/.test(url)), 'no provider is called before the session is checked');
});
