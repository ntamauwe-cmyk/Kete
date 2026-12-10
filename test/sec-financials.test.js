import assert from 'node:assert/strict';
import test from 'node:test';
import {
  annualRevenue, annualProfit, annualIncomeStatement, annualBalanceSheet, annualCashFlow,
  annualReturnOnEquity, annualDebtToEquity, findSecIssuers
} from '../sec-financials.js';
import handler from '../api/sec-research.js';

const facts = {
  cik: 789019, entityName: 'Microsoft Corp',
  facts: { 'us-gaap': {
    RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [
      { start: '2025-07-01', end: '2026-06-30', filed: '2026-07-30', form: '10-K', val: 300, accn: '0000789019-26-000010' },
      { start: '2026-07-01', end: '2026-09-30', filed: '2026-10-23', form: '10-Q', val: 90, accn: '0000789019-26-000023' },
      { start: '2025-07-01', end: '2026-06-30', filed: '2026-08-20', form: '10-K/A', val: 310, accn: '0000789019-26-000013' }
    ] } }
  } }
};

test('selects annual filed revenue and keeps the accession, currency and period', () => {
  const row = annualRevenue(facts);
  assert.equal(row.value, 310);
  assert.equal(row.currency, 'USD');
  assert.equal(row.end, '2026-06-30');
  assert.equal(row.form, '10-K/A');
  assert.match(row.sourceUrl, /\/789019\/000078901926000013\/0000789019-26-000013-index\.html$/);
});

test('preserves annual reported losses, including amendments, under the net income tag', () => {
  const base = facts.facts['us-gaap'].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD[0];
  const company = { ...facts, facts: { 'us-gaap': {
    NetIncomeLoss: { units: { USD: [base, { ...base, val: -42, filed: '2026-09-08', form: '10-K/A' }] } },
    OperatingIncomeLoss: { units: { USD: [base] } }
  } } };
  assert.equal(annualProfit(company).value, -42);
  assert.equal(annualProfit(company).tag, 'NetIncomeLoss');
  delete company.facts['us-gaap'].NetIncomeLoss;
  assert.equal(annualProfit(company), null);
});

test('keeps income statement lines within a single fiscal period, currency and filing', () => {
  const [first, , revised] = facts.facts['us-gaap'].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD;
  const company = { ...facts, facts: { 'us-gaap': {
    ...facts.facts['us-gaap'],
    CostOfRevenue: { units: { USD: [{ ...revised, val: 180 }] } },
    OperatingIncomeLoss: { units: { USD: [{ ...first, val: 120 }] } },
    NetIncomeLoss: { units: { USD: [{ ...revised, val: 103 }], CAD: [{ ...revised, val: 120 }] } }
  } } };
  const statement = annualIncomeStatement(company);
  assert.equal(statement.form, '10-K/A');
  assert.equal(statement.currency, 'USD');
  assert.deepEqual(statement.lines.map(row => [row.label, row.value]), [
    ['Revenue', 310], ['Cost of revenue', 180], ['Net income or loss', 103]
  ]);
});

test('assembles same-day balance sheet facts and checks the two reported totals', () => {
  const point = { end: '2026-06-30', filed: '2026-07-30', form: '10-K', accn: '0000789019-26-000010' };
  const company = { ...facts, facts: { 'us-gaap': {
    Assets: { units: { USD: [{ ...point, val: 800 }, { ...point, end: '2026-09-30', filed: '2026-10-31', form: '10-Q', val: 900 }] } },
    Liabilities: { units: { USD: [{ ...point, val: 250 }] } },
    StockholdersEquity: { units: { USD: [{ ...point, val: 550 }] } },
    LiabilitiesAndStockholdersEquity: { units: { USD: [{ ...point, val: 800 }] } }
  } } };
  const statement = annualBalanceSheet(company);
  assert.equal(statement.end, '2026-06-30');
  assert.equal(statement.start, undefined);
  assert.equal(statement.totalsMatch, true);
  company.facts['us-gaap'].LiabilitiesAndStockholdersEquity.units.USD[0].val = 850;
  assert.equal(annualBalanceSheet(company).totalsMatch, false);
});

test('cash flow preserves signed activity and excludes quarterly and unmatched figures', () => {
  const annual = facts.facts['us-gaap'].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD[0];
  const quarter = { ...annual, start: '2026-07-01', end: '2026-09-30', filed: '2026-10-31', form: '10-Q' };
  const company = { ...facts, facts: { 'us-gaap': {
    NetCashProvidedByUsedInOperatingActivities: { units: { USD: [{ ...annual, val: 150 }, { ...quarter, val: 35 }] } },
    NetCashProvidedByUsedInInvestingActivities: { units: { USD: [{ ...annual, val: -80 }] } },
    NetCashProvidedByUsedInFinancingActivities: { units: { USD: [{ ...annual, val: -25 }], CAD: [{ ...annual, val: 44 }] } }
  } } };
  assert.deepEqual(annualCashFlow(company).lines.map(row => [row.label, row.value]), [
    ['Operating cash flow', 150], ['Investing cash flow', -80], ['Financing cash flow', -25]
  ]);
  assert.equal(annualCashFlow(company).end, '2026-06-30');
});

test('return on equity uses same-filing attributable income and average parent equity', () => {
  const period = facts.facts['us-gaap'].RevenueFromContractWithCustomerExcludingAssessedTax.units.USD[0];
  const { start, ...point } = period;
  const company = { ...facts, facts: { 'us-gaap': {
    NetIncomeLoss: { units: { USD: [{ ...period, val: -12 }] } },
    StockholdersEquity: { units: { USD: [{ ...point, end: '2025-06-30', val: 100 }, { ...point, val: 140 }] } }
  } } };
  assert.equal(annualReturnOnEquity(company).percent, -10);
  assert.equal(annualReturnOnEquity(company).averageEquity, 120);
  company.facts['us-gaap'].StockholdersEquity.units.USD[0].val = -50;
  assert.equal(annualReturnOnEquity(company), null);
});

test('debt-to-equity uses current and non-current debt in place of total liabilities', () => {
  const point = { end: '2026-06-30', filed: '2026-07-30', form: '10-K', accn: '0000789019-26-000010' };
  const us = {
    Assets: { units: { USD: [{ ...point, val: 1000 }] } },
    DebtCurrent: { units: { USD: [{ ...point, val: 30 }] } },
    LongTermDebtNoncurrent: { units: { USD: [{ ...point, val: 70 }] } },
    Liabilities: { units: { USD: [{ ...point, val: 400 }] } },
    StockholdersEquity: { units: { USD: [{ ...point, val: 600 }] } }
  };
  const company = { ...facts, facts: { 'us-gaap': us } };
  assert.equal(annualDebtToEquity(company).debt, 100);
  assert.equal(annualDebtToEquity(company).multiple, 100 / 600);
  us.StockholdersEquity.units.USD[0].val = 0;
  assert.equal(annualDebtToEquity(company), null);
  us.StockholdersEquity.units.USD[0].val = 600;
  delete us.DebtCurrent;
  assert.equal(annualDebtToEquity(company), null);
});

test('searches the SEC issuer catalogue by name without requiring an exchange or CIK', () => {
  const directory = {
    fields: ['cik', 'name', 'ticker', 'exchange'],
    data: [[789019, 'MICROSOFT CORP', 'MSFT', 'Nasdaq'], [11, 'A SECOND ISSUER', 'SECOND', null]]
  };
  assert.deepEqual(findSecIssuers(directory, 'MSFT'), [
    { cik: '0000789019', name: 'MICROSOFT CORP', ticker: 'MSFT', exchange: 'Nasdaq' }
  ]);
  assert.equal(findSecIssuers(directory, 'microsoft')[0].ticker, 'MSFT');
  assert.deepEqual(findSecIssuers(directory, 'SECOND'), []);
});

test('the SEC connection waits for an approved contact and is private to Preview admins', async t => {
  const env = { VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_REF: 'kete-brand-assets' };
  const previous = Object.fromEntries([...Object.keys(env), 'SEC_EDGAR_USER_AGENT'].map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  delete process.env.SEC_EDGAR_USER_AGENT;
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  let callsToSec = 0;
  const id = '12345678-1234-1234-1234-123456789012';
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id, email_confirmed_at: '2026-12-01' });
    if (url.pathname === '/rest/v1/kete_admins') return Response.json([{ user_id: id }]);
    assert.equal(url.href, 'https://data.sec.gov/api/xbrl/companyfacts/CIK0000789019.json');
    assert.equal(options.headers['User-Agent'], 'Example Research contact@example.invalid');
    callsToSec++;
    return Response.json(facts);
  });
  async function request(authorization = 'Bearer test-session') {
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; }
    };
    await handler({ method: 'GET', headers: { authorization }, query: { cik: '789019' } }, response);
    return response;
  }
  assert.equal((await request('')).statusCode, 401);
  assert.equal((await request()).statusCode, 503);
  assert.equal(callsToSec, 0);
  process.env.SEC_EDGAR_USER_AGENT = 'Example Research contact@example.invalid';
  const result = await request();
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers['Cache-Control'], 'private, no-store');
  assert.equal(result.body.revenue.value, 310);
  assert.equal(callsToSec, 1);
});
