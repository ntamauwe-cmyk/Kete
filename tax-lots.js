// Tax lots (checklist 4.7 foundation): first-in, first-out purchase lots from the investor's recorded trades.
// Kete's portfolio figures use weighted average cost; many tax authorities use other methods, so lots are shown
// as facts only. No tax rate, eligibility rule or suggestion is applied until a professional reviews each country.
const precision = 1e8;
const round = value => Math.round(value * precision) / precision;
const byTime = (a, b) => Date.parse(a.executed_at) - Date.parse(b.executed_at) ||
  Date.parse(a.created_at) - Date.parse(b.created_at) || String(a.id ?? '').localeCompare(String(b.id ?? ''));

export const lotMethodNote = 'Lots are matched first in, first out (FIFO). Your portfolio totals use weighted average cost, so realized results here can differ. Tax rules on which method applies, holding periods and allowances vary by country; confirm with a tax professional before acting.';

export function buildTaxLots(trades) {
  const listings = new Map();
  for (const trade of [...trades].sort(byTime)) {
    const currency = String(trade.currency).trim();
    const key = trade.instrument_id.toLowerCase() + ':' + currency;
    const listing = listings.get(key) || { key, symbol: trade.symbol, name: trade.instrument_name, currency, asset: trade.asset_type, open: [], disposals: [], incomplete: false };
    listings.set(key, listing);
    const units = round(Number(trade.units));
    const price = Number(trade.unit_price);
    const fees = Number(trade.trade_fees ?? 0);
    if (!(units > 0) || !(price >= 0)) continue;
    if (trade.side === 'buy') {
      listing.open.push({ acquired: trade.executed_at, units, costPerUnit: (units * price + fees) / units, tradeId: trade.id });
      continue;
    }
    let remaining = units;
    const proceedsPerUnit = (units * price - fees) / units;
    const matched = [];
    while (remaining > 0 && listing.open.length) {
      const lot = listing.open[0];
      const take = Math.min(lot.units, remaining);
      matched.push({ acquired: lot.acquired, units: take, cost: take * lot.costPerUnit, proceeds: take * proceedsPerUnit,
        gain: take * (proceedsPerUnit - lot.costPerUnit), daysHeld: Math.floor((Date.parse(trade.executed_at) - Date.parse(lot.acquired)) / 86400000) });
      lot.units = round(lot.units - take);
      remaining = round(remaining - take);
      if (lot.units === 0) listing.open.shift();
    }
    if (remaining > 0) listing.incomplete = true;
    listing.disposals.push({ sold: trade.executed_at, units: round(units - remaining), unmatchedUnits: remaining, lots: matched,
      gain: matched.reduce((sum, lot) => sum + lot.gain, 0) });
  }
  return [...listings.values()];
}

// Adds per-lot unrealized results when a current price is known for the listing.
export function valueLots(listing, price, asOf = new Date()) {
  const known = Number.isFinite(price) && price > 0;
  return listing.open.map(lot => ({
    ...lot,
    cost: lot.units * lot.costPerUnit,
    value: known ? lot.units * price : null,
    gain: known ? lot.units * (price - lot.costPerUnit) : null,
    daysHeld: Math.floor((asOf.getTime() - Date.parse(lot.acquired)) / 86400000)
  }));
}

// escape must HTML-escape any value. prices maps listing key to a provider price (or is empty).
export function taxLotsMarkup(trades, { prices = new Map(), escape: esc, money, asOf = new Date() }) {
  const listings = buildTaxLots(trades).filter(listing => listing.open.length || listing.disposals.length);
  if (!listings.length) return '';
  const date = value => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const sections = listings.map(listing => {
    const lots = valueLots(listing, prices.get(listing.key), asOf);
    const lotRows = lots.map(lot => `<tr><td>${esc(date(lot.acquired))}</td><td>${esc(Number(lot.units.toFixed(8)).toLocaleString())}</td>
      <td>${esc(money(lot.costPerUnit, listing.currency))}</td><td>${esc(money(lot.cost, listing.currency))}</td>
      <td>${lot.gain === null ? 'Price unavailable' : esc(money(lot.gain, listing.currency))}</td><td>${esc(lot.daysHeld)} days</td></tr>`).join('');
    const disposals = listing.disposals.map(sale => `<li>${esc(date(sale.sold))}: sold ${esc(sale.units)} from ${sale.lots.length} lot${sale.lots.length === 1 ? '' : 's'}, FIFO result ${esc(money(sale.gain, listing.currency))}${sale.unmatchedUnits ? ` · ${esc(sale.unmatchedUnits)} units have no recorded purchase` : ''}</li>`).join('');
    return `<details class="tax-lot-listing" data-preserve="lots:${esc(listing.key)}"><summary><strong>${esc(listing.symbol)}</strong> · ${esc(listing.currency)} · ${lots.length} open lot${lots.length === 1 ? '' : 's'}${listing.incomplete ? ' · needs earlier purchase records' : ''}</summary>
      ${lots.length ? `<div class="investor-table-wrap"><table class="investor-table"><thead><tr><th scope="col">Acquired</th><th scope="col">Units</th><th scope="col">Cost per unit</th><th scope="col">Lot cost</th><th scope="col">Unrealized result</th><th scope="col">Held</th></tr></thead><tbody>${lotRows}</tbody></table></div>` : '<p class="health-note">No open lots.</p>'}
      ${disposals ? `<ul class="tax-lot-sales">${disposals}</ul>` : ''}</details>`;
  }).join('');
  return `<section class="investor-panel tax-lots" aria-labelledby="taxLotsTitle">
    <div class="investor-panel-head"><div><span class="investor-kicker">TAX RECORDS</span><h2 id="taxLotsTitle">Purchase lots</h2></div></div>
    <p class="investor-panel-copy">Each purchase you recorded, what remains of it, and how sales were matched. Costs include recorded fees; unrealized results use the latest delayed quote shown in Holdings.</p>
    ${sections}
    <p class="health-disclaimer">${esc(lotMethodNote)}</p>
  </section>`;
}
