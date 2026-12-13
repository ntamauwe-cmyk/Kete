import assert from 'node:assert/strict';
import test from 'node:test';
import { answer, articles } from '../help-centre.js';

const id = question => { const result = answer(question); return result.kind === 'article' ? result.article.id : result.kind; };

test('common questions reach the right article', () => {
  const expected = {
    'How do I record a trade?': 'record-trade',
    'how do i initiate a trade': 'record-trade',
    'I entered the wrong units, how do I delete a trade record?': 'delete-trade',
    'Why are prices delayed?': 'prices',
    'what does largest single holding limit mean': 'risk-limits',
    'Can I retake the risk questionnaire?': 'risk-profile',
    'where should new money go in my model plan': 'model-plans',
    'download a statement as PDF': 'statement',
    'Does Kete calculate capital gains tax?': 'tax',
    'How do I add a retirement goal?': 'goals',
    'my browser is not verified': 'device-verification',
    'I see a sign in from an unknown network': 'sessions',
    'is my personal data encrypted': 'data-protection',
    'how does inflation affect purchasing power': 'inflation',
    'Does Kete hold my money?': 'what-kete-does'
  };
  for (const [question, article] of Object.entries(expected)) assert.equal(id(question), article, question);
});

test('investment advice is declined, never answered', () => {
  for (const question of ['Should I buy MTN shares?', 'Is Dangote Cement a good investment?', 'Which stock should I pick?', 'recommend an ETF', 'Will Safaricom go up next week?']) {
    const result = answer(question);
    assert.equal(result.kind, 'advice', question);
    assert.match(result.reply, /cannot tell you whether to buy or sell/);
  }
});

test('money, order and identity questions go to the provider', () => {
  for (const question of ['How do I withdraw my money?', 'my deposit has not arrived', 'my order is stuck', 'update my BVN']) {
    assert.equal(answer(question).kind, 'provider', question);
  }
});

test('account deletion questions are answered with the in-app steps', () => {
  const result = answer('How do I delete my Kete account?');
  assert.equal(result.article?.id ?? result.id ?? result.articles?.[0]?.id, 'delete-account', JSON.stringify(result).slice(0, 200));
});

test('anything without a reliable match is handed off instead of guessed', () => {
  for (const question of ['what is the weather in Lagos', 'zzzz qqqq', 'ok']) {
    assert.ok(['handoff', 'empty'].includes(answer(question).kind), question);
  }
  assert.equal(answer('').kind, 'empty');
  assert.equal(answer('x'.repeat(5000)).kind, 'handoff', 'long input is truncated and handled');
});

test('every article names where it applies and links to a real view', () => {
  const views = new Set(['overview', 'portfolio', 'plan', 'security']);
  const ids = new Set();
  for (const article of articles) {
    assert.ok(article.title && article.answer && article.where && article.keywords, article.id);
    assert.ok(views.has(article.view), article.id);
    assert.ok(!ids.has(article.id)); ids.add(article.id);
    assert.doesNotMatch(article.answer, /guarantee|risk-free|will (rise|grow)/i, article.id);
  }
});
