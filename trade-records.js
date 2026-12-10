// Correcting recorded trades: an investor may delete a record they entered by mistake, unless a later recorded sale
// of the same listing depends on its units. Kete records do not change anything at the investor's broker.
const precision = 1e8;
const round = value => Math.round(value * precision) / precision;
const listingOf = trade => trade.instrument_id.toLowerCase() + ':' + String(trade.currency).trim();
const byTime = (a, b) => Date.parse(a.executed_at) - Date.parse(b.executed_at) ||
  Date.parse(a.created_at) - Date.parse(b.created_at) || String(a.id ?? '').localeCompare(String(b.id ?? ''));

// Returns null when the record can be deleted, otherwise a message explaining why not.
export function deletionBlocker(trades, id) {
  const target = trades.find(trade => trade.id === id);
  if (!target) return 'This trade record no longer exists. Refresh the page.';
  if (target.side !== 'buy') return null;
  const listing = listingOf(target);
  const oversold = rows => {
    let units = 0;
    for (const trade of rows.filter(row => listingOf(row) === listing).sort(byTime)) {
      units = round(units + (trade.side === 'buy' ? 1 : -1) * Number(trade.units));
      if (units < 0) return true;
    }
    return false;
  };
  // Records that were already oversold stay deletable; only a deletion that creates a shortfall is refused.
  if (!oversold(trades) && oversold(trades.filter(trade => trade.id !== id))) {
    return `A later recorded sale of ${target.symbol} uses these units. Delete that sale first, then this purchase.`;
  }
  return null;
}
