const day = 86400000;
const annualForms = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A']);
const revenueTags = [
  ['us-gaap', 'RevenueFromContractWithCustomerExcludingAssessedTax'],
  ['us-gaap', 'Revenues'],
  ['us-gaap', 'SalesRevenueNet'],
  ['ifrs-full', 'Revenue']
];
const profitTags = [
  ['us-gaap', 'NetIncomeLoss'],
  ['us-gaap', 'ProfitLoss'],
  ['ifrs-full', 'ProfitLossAttributableToOwnersOfParent'],
  ['ifrs-full', 'ProfitLoss']
];

export function normalizeCik(value) {
  const cik = String(value ?? '');
  return /^\d{1,10}$/.test(cik) && Number(cik) > 0 ? cik.padStart(10, '0') : null;
}

export function findSecIssuers(directory, query) {
  const term = query.trim().toUpperCase();
  if (!term || !Array.isArray(directory?.fields) || !Array.isArray(directory?.data)) return [];
  const [cikIndex, nameIndex, tickerIndex, exchangeIndex] = ['cik', 'name', 'ticker', 'exchange']
    .map(field => directory.fields.indexOf(field));
  if ([cikIndex, nameIndex, tickerIndex, exchangeIndex].includes(-1)) return [];
  return directory.data.flatMap(row => {
    const cik = normalizeCik(row[cikIndex]);
    const name = row[nameIndex];
    const ticker = row[tickerIndex];
    const exchange = row[exchangeIndex];
    if (!cik || typeof name !== 'string' || typeof ticker !== 'string' || typeof exchange !== 'string' || !exchange) return [];
    const tickerCode = ticker.toUpperCase();
    const issuerName = name.toUpperCase();
    const rank = tickerCode === term ? 0 : tickerCode.startsWith(term) ? 1 : issuerName.startsWith(term) ? 2 : issuerName.includes(term) ? 3 : -1;
    return rank >= 0 ? [{ rank, cik, name, ticker, exchange }] : [];
  }).sort((first, second) => first.rank - second.rank || first.name.localeCompare(second.name))
    .slice(0, 12).map(({ rank, ...row }) => row);
}

const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function annualFigure(company, tags, reference, instant = false) {
  const cik = normalizeCik(company?.cik);
  if (!cik || !company.facts) return null;
  const reported = [];

  for (const [priority, [taxonomy, tag]] of tags.entries()) {
    const units = company.facts[taxonomy]?.[tag]?.units ?? {};
    for (const [currency, facts] of Object.entries(units)) {
      if (!/^[A-Z]{3}$/.test(currency) || !Array.isArray(facts)) continue;
      if (reference && currency !== reference.currency) continue;
      for (const fact of facts) {
        if (!annualForms.has(fact?.form) || !Number.isFinite(fact.val) ||
            !isoDate(fact.end) || !isoDate(fact.filed) || fact.filed < fact.end ||
            !/^\d{10}-\d{2}-\d{6}$/.test(fact.accn ?? '')) continue;
        if (reference && (fact.start !== reference.start || fact.end !== reference.end ||
            fact.accn !== reference.accession)) continue;
        if (instant) {
          if (fact.start !== undefined) continue;
        } else {
          if (!isoDate(fact.start)) continue;
          const duration = (Date.parse(fact.end) - Date.parse(fact.start)) / day;
          if (duration < 330 || duration > 400) continue;
        }
        reported.push({ ...fact, currency, taxonomy, tag, priority });
      }
    }
  }
  reported.sort((a, b) => b.end.localeCompare(a.end) || a.priority - b.priority || b.filed.localeCompare(a.filed));
  const [latest] = reported;
  if (!latest) return null;
  const { val, currency, start, end, filed, form, accn, taxonomy, tag } = latest;
  const sourceUrl = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accn.replaceAll('-', '')}/${accn}-index.html`;
  return { value: val, currency, start, end, filed, form, taxonomy, tag, accession: accn, sourceUrl };
}

export const annualRevenue = company => annualFigure(company, revenueTags);
export const annualProfit = company => annualFigure(company, profitTags);

const incomeLines = [
  ['Revenue', revenueTags],
  ['Cost of revenue', [
    ['us-gaap', 'CostOfRevenue'], ['us-gaap', 'CostOfGoodsAndServicesSold'], ['ifrs-full', 'CostOfSales']
  ]],
  ['Gross profit', [['us-gaap', 'GrossProfit'], ['ifrs-full', 'GrossProfit']]],
  ['Operating income or loss', [['us-gaap', 'OperatingIncomeLoss'], ['ifrs-full', 'ProfitLossFromOperatingActivities']]],
  ['Income tax expense or benefit', [['us-gaap', 'IncomeTaxExpenseBenefit'], ['ifrs-full', 'IncomeTaxExpenseContinuingOperations']]],
  ['Net income or loss', profitTags]
];

function annualStatement(company, reference, definitions, instant = false) {
  if (!reference) return null;
  const lines = definitions.flatMap(([label, tags]) => {
    const fact = annualFigure(company, tags, reference, instant);
    return fact ? [{ label, value: fact.value, taxonomy: fact.taxonomy, tag: fact.tag }] : [];
  });
  if (lines.length < 2) return null;
  return {
    start: reference.start, end: reference.end, currency: reference.currency,
    filed: reference.filed, form: reference.form, sourceUrl: reference.sourceUrl, lines
  };
}

export function annualIncomeStatement(company) {
  return annualStatement(company, annualRevenue(company) ?? annualProfit(company), incomeLines);
}

const assetsTags = [['us-gaap', 'Assets'], ['ifrs-full', 'Assets']];
const equityTags = [
  ['us-gaap', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  ['us-gaap', 'StockholdersEquity'], ['ifrs-full', 'Equity']
];
const combinedTags = [['us-gaap', 'LiabilitiesAndStockholdersEquity'], ['ifrs-full', 'EquityAndLiabilities']];
const balanceLines = [
  ['Cash and cash equivalents', [['us-gaap', 'CashAndCashEquivalentsAtCarryingValue'], ['ifrs-full', 'CashAndCashEquivalents']]],
  ['Current assets', [['us-gaap', 'AssetsCurrent'], ['ifrs-full', 'CurrentAssets']]],
  ['Total assets', assetsTags],
  ['Current liabilities', [['us-gaap', 'LiabilitiesCurrent'], ['ifrs-full', 'CurrentLiabilities']]],
  ['Total liabilities', [['us-gaap', 'Liabilities'], ['ifrs-full', 'Liabilities']]],
  ['Reported equity', equityTags],
  ['Reported liabilities and equity', combinedTags]
];

export function annualBalanceSheet(company) {
  const assets = annualFigure(company, assetsTags, undefined, true);
  const statement = annualStatement(company, assets, balanceLines, true);
  if (!statement) return null;
  const combined = annualFigure(company, combinedTags, assets, true);
  return {
    ...statement, totalsMatch: combined ? Math.abs(assets.value - combined.value) <= 0.005 : null
  };
}

const operatingCashTags = [
  ['us-gaap', 'NetCashProvidedByUsedInOperatingActivities'], ['ifrs-full', 'CashFlowsFromUsedInOperatingActivities']
];
const cashFlowLines = [
  ['Operating cash flow', operatingCashTags],
  ['Investing cash flow', [
    ['us-gaap', 'NetCashProvidedByUsedInInvestingActivities'], ['ifrs-full', 'CashFlowsFromUsedInInvestingActivities']
  ]],
  ['Financing cash flow', [
    ['us-gaap', 'NetCashProvidedByUsedInFinancingActivities'], ['ifrs-full', 'CashFlowsFromUsedInFinancingActivities']
  ]],
  ['Effect of exchange rates on cash', [
    ['us-gaap', 'EffectOfExchangeRateOnCashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'],
    ['us-gaap', 'EffectOfExchangeRateOnCashAndCashEquivalents'],
    ['ifrs-full', 'EffectOfExchangeRateChangesOnCashAndCashEquivalents']
  ]],
  ['Reported net change in cash', [
    ['us-gaap', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseIncludingExchangeRateEffect'],
    ['us-gaap', 'CashAndCashEquivalentsPeriodIncreaseDecrease'],
    ['ifrs-full', 'IncreaseDecreaseInCashAndCashEquivalents']
  ]]
];

export function annualCashFlow(company) {
  return annualStatement(company, annualFigure(company, operatingCashTags), cashFlowLines);
}

const parentIncomeTags = [['us-gaap', 'NetIncomeLoss'], ['ifrs-full', 'ProfitLossAttributableToOwnersOfParent']];
const parentEquityTags = [['us-gaap', 'StockholdersEquity'], ['ifrs-full', 'EquityAttributableToOwnersOfParent']];

export function annualReturnOnEquity(company) {
  const profit = annualFigure(company, parentIncomeTags);
  if (!profit) return null;
  const opening = new Date(Date.parse(profit.start) - day).toISOString().slice(0, 10);
  const reference = { currency: profit.currency, accession: profit.accession, end: profit.end };
  const equityTags = parentEquityTags.filter(([taxonomy]) => taxonomy === profit.taxonomy);
  const startEquity = annualFigure(company, equityTags, { ...reference, end: opening }, true)?.value;
  const endEquity = annualFigure(company, equityTags, reference, true)?.value;
  if (!(startEquity > 0 && endEquity > 0)) return null;
  const averageEquity = startEquity / 2 + endEquity / 2;
  const percent = profit.value / averageEquity * 100;
  if (!Number.isFinite(percent)) return null;
  return {
    percent, averageEquity, netIncome: profit.value, currency: profit.currency,
    start: profit.start, end: profit.end, sourceUrl: profit.sourceUrl
  };
}

const debtTags = {
  'us-gaap': ['DebtCurrent', 'LongTermDebtNoncurrent'],
  'ifrs-full': ['CurrentBorrowings', 'NoncurrentBorrowings']
};

export function annualDebtToEquity(company) {
  const assets = annualFigure(company, assetsTags, undefined, true);
  if (!assets) return null;
  const { taxonomy, currency, end, sourceUrl } = assets;
  const equity = annualFigure(company, equityTags.filter(([name]) => name === taxonomy), assets, true)?.value;
  const [current, noncurrent] = debtTags[taxonomy].map(tag => annualFigure(company, [[taxonomy, tag]], assets, true)?.value);
  if (!(equity > 0 && current >= 0 && noncurrent >= 0)) return null;
  const debt = current + noncurrent;
  const multiple = debt / equity;
  if (!Number.isFinite(multiple)) return null;
  return { multiple, debt, equity, currency, end, sourceUrl };
}
