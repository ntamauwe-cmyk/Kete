import assert from 'node:assert/strict';
import test from 'node:test';
import { alpacaDecline, coachingEnabled, coachingStorageKey, declineLimits, myStocksDecline, sellPrompt, sellPromptMarkup, setCoaching } from '../sell-coaching.js';

const at = '2026-12-10T14:05:00Z';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const alpaca = (price, lastdayPrice, avgEntryPrice, side = 'long') => ({ symbol: 'AAPL', side, price, lastdayPrice, avgEntryPrice });

test('declines are calculated from broker-reported prices, not supplied percentages', () => {
  const decline = alpacaDecline(alpaca('90', '100', '150'), at);
  assert.equal(decline.sessionPct, -10);
  assert.equal(decline.fromCostPct, -40);
  assert.equal(decline.source, 'Alpaca paper account');
  const prompt = sellPrompt(decline);
  assert.deepEqual(prompt.facts, ['AAPL is 10.0% below the previous close.', 'AAPL is 40.0% below your average entry price.']);
  assert.equal(prompt.source, 'Alpaca paper account · Thu, 10 Dec 2026 14:05:00 UTC');
});

test('no prompt without a significant, verifiable decline', () => {
  assert.equal(sellPrompt(alpacaDecline(alpaca('96', '100', '110'), at)), null, 'small falls do not prompt');
  assert.equal(sellPrompt(alpacaDecline(alpaca('120', '100', '90'), at)), null, 'gains do not prompt');
  assert.equal(alpacaDecline(alpaca('', '100', '150'), at), null, 'missing price');
  assert.equal(alpacaDecline(alpaca('90', '100', '150'), 'not a date'), null, 'missing observation time');
  assert.equal(alpacaDecline(alpaca('90', '100', '150', 'short'), at), null, 'short positions are not sales of holdings');
  assert.equal(alpacaDecline(undefined, at), null, 'no position');
  const onlySession = sellPrompt(alpacaDecline(alpaca('94', '100', null), at));
  assert.deepEqual(onlySession.facts, ['AAPL is 6.0% below the previous close.']);
  assert.equal(sellPrompt(alpacaDecline(alpaca(String(100 + declineLimits.session), '100', null), at)).facts.length, 1, 'the limit itself prompts');
});

test('MyStocks prompts use valued, current holdings against invested capital', () => {
  const holding = { symbol: 'SCOM', valued: true, stale: false, investedUsd: 1000, gainUsd: -250, asOf: at };
  assert.deepEqual(sellPrompt(myStocksDecline(holding)).facts, ['SCOM is 25.0% below the capital you invested, in US dollars.']);
  assert.equal(myStocksDecline({ ...holding, stale: true }), null);
  assert.equal(myStocksDecline({ ...holding, valued: false }), null);
  assert.equal(myStocksDecline({ ...holding, investedUsd: 0 }), null);
  assert.equal(myStocksDecline({ ...holding, gainUsd: null }), null);
  assert.equal(myStocksDecline({ ...holding, gainUsd: undefined }), null);
  assert.equal(myStocksDecline({ ...holding, gainUsd: 'n/a' }), null);
  assert.equal(myStocksDecline({ ...holding, asOf: null }), null);
  assert.equal(sellPrompt(myStocksDecline({ ...holding, gainUsd: -100 })), null);
});

test('the prompt is neutral, balanced and contains no control over the order', () => {
  const prompt = sellPrompt(alpacaDecline(alpaca('70', '100', '100'), at));
  const html = sellPromptMarkup(prompt, { enabled: true, escape: esc });
  assert.match(html, /Selling can be the right decision/);
  assert.match(html, /Prices can keep falling as well as recover/);
  assert.doesNotMatch(html, /\b(don’t sell|do not sell|hold on|panic|wait|act now|hurry)\b/i);
  assert.doesNotMatch(html, /disabled|data-alpaca-confirm|data-provider-action|setTimeout|countdown/);
  assert.equal((html.match(/<button/g) || []).length, 1, 'only the switch-off control');
  assert.match(html, /data-coaching-toggle="off"/);
  assert.doesNotMatch(sellPromptMarkup({ ...prompt, facts: ['<script>x</script>'] }, { enabled: true, escape: esc }), /<script>/);
  assert.equal(sellPromptMarkup(null, { enabled: true, escape: esc }), '');
});

test('investors can turn the questions off and back on', () => {
  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  assert.equal(coachingEnabled(storage), true);
  setCoaching(storage, false);
  assert.equal(store.get(coachingStorageKey), 'off');
  assert.equal(coachingEnabled(storage), false);
  assert.match(sellPromptMarkup(null, { enabled: false, escape: esc }), /questions are off.*data-coaching-toggle="on"/s);
  setCoaching(storage, true);
  assert.equal(coachingEnabled(storage), true);
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(coachingEnabled(broken), true);
  assert.doesNotThrow(() => setCoaching(broken, false));
});
