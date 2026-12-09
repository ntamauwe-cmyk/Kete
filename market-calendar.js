const normalized = value => typeof value === 'string' ? value.trim().toUpperCase() : '';
const string = value => typeof value === 'string' ? value.trim() : '';

function eventDate(value) {
  const date = string(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : '';
}

export function declaredDividends(declarations) {
  const unique = new Map();
  for (const row of declarations) {
    const id = string(row?.id);
    const symbol = normalized(row?.symbol);
    const currency = normalized(row?.currency);
    const status = normalized(row?.status);
    if (!id || !/^[A-Z0-9][A-Z0-9._:-]{0,28}\.[A-Z]{2}$/.test(symbol) || !/^[A-Z]{3}$/.test(currency)) continue;
    if (status === 'CANCELLED' || status === 'CANCELED') {
      unique.set(id, null);
      continue;
    }
    if (status !== 'DECLARED' || (unique.has(id) && unique.get(id) === null)) continue;
    const exDate = eventDate(row.exDividendDate);
    const paymentDate = eventDate(row.paymentDate);
    if (!exDate && !paymentDate) continue;
    unique.set(id, {
      id, symbol, currency, exDate, paymentDate,
      amount: Number.isFinite(row.amount) && row.amount > 0 ? row.amount : null
    });
  }
  return [...unique.values()].filter(Boolean).sort((a, b) =>
    (a.exDate || a.paymentDate).localeCompare(b.exDate || b.paymentDate));
}

export function watchlistCalendar(dividends, bonds, saved, today = new Date().toISOString().slice(0, 10)) {
  const dividendsForWatchlist = new Set(saved.map(item =>
    normalized(item.instrument_symbol) + '|' + normalized(item.instrument_currency)));
  const bondsForWatchlist = new Set(saved.map(item => item.instrument_id));
  const upcomingDividends = dividends.filter(event =>
    dividendsForWatchlist.has(event.symbol + '|' + event.currency) &&
    [event.exDate, event.paymentDate].some(date => date >= today));
  const upcomingMaturities = bonds.flatMap(bond => {
    const maturity = eventDate(bond.bondPricing?.maturity);
    if (!bondsForWatchlist.has(bond.assetId) || !maturity || maturity < today) return [];
    return [{ id: bond.assetId, name: bond.name, symbol: bond.symbol, maturity }];
  }).sort((a, b) => a.maturity.localeCompare(b.maturity));
  return { upcomingDividends, upcomingMaturities };
}
