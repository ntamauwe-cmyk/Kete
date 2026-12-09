const normalize = value => String(value ?? '').trim().toUpperCase();
const listingKey = (symbol, currency, venue) => [symbol, currency, venue].map(normalize).join('|');

function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function indexMarketQuotes(quotes) {
  const index = new Map();
  for (const quote of quotes) {
    if (!quote?.symbol || !quote.currency) continue;
    for (const venue of [quote.exchange, quote.exchangeMic]) {
      if (venue) index.set(listingKey(quote.symbol, quote.currency, venue), quote);
    }
  }
  return index;
}

export function quoteForListing(index, listing) {
  if (!listing.symbol || !listing.currency) return null;
  return index.get(listingKey(listing.symbol, listing.currency, listing.exchange)) ??
    index.get(listingKey(listing.symbol, listing.currency, listing.exchangeMic)) ?? null;
}

export function quoteValues(quote) {
  const price = number(quote?.price ?? quote?.lastPrice ?? quote?.last ?? quote?.close);
  if (price === null || price <= 0) return { price: null, percent: null };
  const previous = number(quote?.previousClose);
  return {
    price,
    percent: number(quote?.changePct) ?? (previous > 0 ? (price - previous) / previous * 100 : null)
  };
}
