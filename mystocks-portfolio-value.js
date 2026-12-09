function amount(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed) < Number.MAX_SAFE_INTEGER / 100 ? parsed : null;
}

const cents = value => Math.round(value * 100);
const assetNames = {
  STOCK: 'Stocks', EQUITY: 'Stocks', ETF: 'ETFs', BOND: 'Bonds', DEBENTURE: 'Debentures',
  FUND: 'Funds', MUTUAL_FUND: 'Funds', PRE_IPO: 'Private investments', OPPORTUNITY: 'Private investments'
};

export function reconcileMyStocksValue(holdings, cashBalance, summary) {
  const cash = amount(cashBalance);
  const reportedCash = amount(summary?.walletBalance);
  const reportedHoldings = amount(summary?.portfolioValue);
  const reportedTotal = amount(summary?.totalValue);
  let pricedHoldings = 0;
  let staleHoldings = 0;
  let pricedValue = 0;
  const exposures = new Map();

  for (const holding of holdings) {
    const value = amount(holding.valueUsd);
    if (!holding.valued || value === null || value < 0) continue;
    pricedHoldings++;
    pricedValue += value;
    const name = assetNames[String(holding.assetType ?? '').trim().toUpperCase()] ?? 'Unclassified holdings';
    exposures.set(name, (exposures.get(name) ?? 0) + value);
    if (holding.stale) staleHoldings++;
  }

  const holdingsValue = pricedHoldings === holdings.length ? amount(pricedValue) : null;
  const calculatedTotal = cash === null || holdingsValue === null ? null : amount(cash + holdingsValue);
  let state = 'incomplete';
  if ([calculatedTotal, reportedCash, reportedHoldings, reportedTotal].every(value => value !== null)) {
    state = cents(cash) === cents(reportedCash) &&
      cents(holdingsValue) === cents(reportedHoldings) &&
      cents(calculatedTotal) === cents(reportedTotal) ? 'matched' : 'difference';
  }
  if (cash > 0) exposures.set('Cash', cash);
  const allocation = state === 'matched' && calculatedTotal > 0 && cash >= 0
    ? [...exposures].filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([asset, valueUsd]) => ({ asset, valueUsd, percent: valueUsd / calculatedTotal * 100 }))
    : [];

  return { holdingsValue, calculatedTotal, reportedTotal, state, pricedHoldings, staleHoldings, allocation };
}
