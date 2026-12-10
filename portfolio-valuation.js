const normalize = value => String(value ?? '').trim().toUpperCase();
const positionKey = (symbol, currency, exchange) => [symbol, currency, exchange].map(normalize).join(':');

function priceValue(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return null;
  const price = Number(value);
  return Number.isFinite(price) && price > 0 ? price : null;
}

export function valueHoldings(positions, realized, quotes) {
  const quotesByListing = new Map();
  for (const quote of quotes) {
    const symbol = quote.symbol || quote.ticker;
    if (!symbol || !quote.currency) continue;
    for (const exchange of [quote.exchange, quote.exchangeMic]) {
      if (exchange) quotesByListing.set(positionKey(symbol, quote.currency, exchange), quote);
    }
  }

  const totals = new Map();
  const currencyTotal = currency => {
    if (!totals.has(currency)) {
      totals.set(currency, { count: 0, priced: 0, compared: 0, openCost: 0, marketValue: 0,
        previousValue: 0, sessionResult: 0, realized: 0, byAsset: new Map(), costByAsset: new Map() });
    }
    return totals.get(currency);
  };
  for (const [currency, profit] of realized) currencyTotal(currency).realized = profit;

  const holdings = positions.map(position => {
    const quote = quotesByListing.get(positionKey(position.symbol, position.currency, position.exchange));
    const price = priceValue(quote?.price ?? quote?.lastPrice ?? quote?.last ?? quote?.close);
    const previous = priceValue(quote?.previousClose);
    const marketValue = price === null ? null : price * position.units;
    const gain = marketValue === null ? null : marketValue - position.cost;
    const gainPct = gain === null || !position.cost ? null : (gain / position.cost) * 100;
    const sessionPct = price === null || previous === null ? null : ((price - previous) / previous) * 100;
    const total = currencyTotal(position.currency);
    total.count++;
    total.openCost += position.cost;
    total.costByAsset.set(position.asset, (total.costByAsset.get(position.asset) || 0) + position.cost);
    if (marketValue !== null) {
      total.priced++;
      total.marketValue += marketValue;
      total.byAsset.set(position.asset, (total.byAsset.get(position.asset) || 0) + marketValue);
    }
    if (sessionPct !== null) {
      total.compared++;
      total.previousValue += previous * position.units;
      total.sessionResult += (price - previous) * position.units;
    }
    return { ...position, quote, price, marketValue, gain, gainPct, sessionPct };
  });

  const currencies = [...totals].map(([currency, total]) => {
    const pricesComplete = total.priced === total.count;
    const sessionComplete = total.count > 0 && total.compared === total.count;
    const allocationBasis = pricesComplete ? 'market value' : 'recorded cost';
    const allocationValues = pricesComplete ? total.byAsset : total.costByAsset;
    const allocationTotal = pricesComplete ? total.marketValue : total.openCost;
    return {
      currency, count: total.count, priced: total.priced, realized: total.realized,
      marketValue: pricesComplete ? total.marketValue : null,
      overallResult: pricesComplete ? total.realized + total.marketValue - total.openCost : null,
      sessionResult: sessionComplete ? total.sessionResult : null,
      sessionPct: sessionComplete ? (total.sessionResult / total.previousValue) * 100 : null,
      allocationBasis,
      allocation: allocationTotal > 0 ? [...allocationValues].map(([asset, value]) => ({
        asset, pct: (value / allocationTotal) * 100
      })).sort((a, b) => b.pct - a.pct) : []
    };
  });
  return { holdings, currencies };
}
