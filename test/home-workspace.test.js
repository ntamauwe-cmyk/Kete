import { test } from 'node:test';
import assert from 'node:assert/strict';
import { products, homeScreen, investScreen, websiteHome, growthProjection } from '../home-workspace.js';
import { detectAppMode } from '../app-mode.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

test('every product has an honest status and only open products link anywhere', () => {
  for (const product of products) {
    assert.ok(['soon', 'later', 'free'].includes(product.status), product.name);
    if (product.status === 'later') assert.equal(product.view, undefined, `${product.name} must not open a page yet`);
  }
  assert.equal(products.find(product => product.name === 'Practice').status, 'free');
});

test('screens show no invented balances, returns or prices', () => {
  const pages = [homeScreen({ signedIn: false, escape: esc }), homeScreen({ signedIn: true, name: 'Ada Obi', escape: esc }), investScreen({ signedIn: true, escape: esc })];
  for (const html of pages) {
    assert.doesNotMatch(html, /\d+(\.\d+)?\s?%/, 'no percentages');
    const amounts = html.match(/(?:₦|US\$|\$)\s?\d[\d,]*(?:\.\d+)?/g) || [];
    assert.deepEqual(amounts.filter(amount => amount !== 'US$10,000'), [], 'only the fixed practice amount');
    assert.doesNotMatch(html, /sandbox|approval|administrator|checklist/i);
  }
});

test('greeting uses the first name only and escapes it', () => {
  assert.match(homeScreen({ signedIn: true, name: 'Ada Obi', escape: esc }), /Hello, Ada</);
  assert.match(homeScreen({ signedIn: true, name: '<b>x</b>', escape: esc }), /Hello, &lt;b&gt;x&lt;\/b&gt;/);
  assert.match(homeScreen({ signedIn: true, name: '', escape: esc }), /Welcome back/);
});

test('website home offers the app as coming soon, with no store link yet', () => {
  const html = websiteHome();
  assert.match(html, /Get the Kete app/);
  assert.match(html, /Coming soon/);
  assert.doesNotMatch(html, /play\.google\.com/);
  assert.match(html, /example, not a promise/);
});

test('growth projection compounds monthly and clamps bad input', () => {
  const flat = growthProjection({ start: 1000, monthly: 100, years: 1, rate: 0 });
  assert.deepEqual(flat, { paidIn: 2200, total: 2200 });
  const grown = growthProjection({ start: 1000, monthly: 0, years: 1, rate: 12 });
  assert.ok(Math.abs(grown.total - 1000 * 1.01 ** 12) < 1e-9);
  const clamped = growthProjection({ start: -5, monthly: 'x', years: 99, rate: 500 });
  assert.equal(clamped.paidIn, 0);
  assert.equal(clamped.total, 0);
});

function fakeWindow(search, stored = null, standalone = false) {
  const classes = new Set();
  const storage = new Map(stored ? [['kete-app', stored]] : []);
  return {
    location: { search },
    sessionStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    matchMedia: () => ({ matches: standalone }),
    document: { documentElement: { classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } } },
    classes, storage
  };
}

test('app mode turns on from the Android start URL and stays on for the session', () => {
  const win = fakeWindow('?source=app');
  assert.equal(detectAppMode(win), true);
  assert.ok(win.classes.has('is-app'));
  assert.equal(win.storage.get('kete-app'), '1');
  assert.equal(detectAppMode(fakeWindow('', '1')), true);
  assert.equal(detectAppMode(fakeWindow('', null, true)), true);
  const site = fakeWindow('');
  assert.equal(detectAppMode(site), false);
  assert.ok(!site.classes.has('is-app'));
});

import { stockBadge, stockLogoUrl } from '../home-workspace.js';

test('stock logos are only taken from MyStocks-hosted SVGs', () => {
  assert.equal(stockLogoUrl('https://mystocks.africa/logos/scom-ke.svg'), 'https://mystocks.africa/logos/scom-ke.svg');
  assert.equal(stockLogoUrl('https://evil.example/logos/x.svg'), null);
  assert.equal(stockLogoUrl('https://mystocks.africa/logos/x.svg?"onerror=1'), null);
  assert.equal(stockLogoUrl('javascript:alert(1)'), null);
  assert.match(stockBadge('SCOM.KE', 'https://mystocks.africa/logos/scom-ke.svg', esc), /SCO<img class="k-logo" src="https:\/\/mystocks\.africa\/logos\/scom-ke\.svg"/);
  assert.doesNotMatch(stockBadge('MTNN.NG', null, esc), /<img/);
});
