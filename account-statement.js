// Account statements (checklist 1.K.1 / 1.K.5): a dated statement of the investor's own recorded trades, with
// opening and closing positions, period activity and per-currency totals, printable to PDF and downloadable as CSV.
// It is built in the browser from rows the investor can already read under row-level security, so no statement
// data leaves the device. It is not a broker statement; the provider's statement remains the official record.
import { summarizeRecordedTrades } from './portfolio-ledger.js';

export const statementNotice = 'Prepared by Kete from trades you recorded. It is not a broker statement and has not been checked against your provider; your provider’s statement is the official record of your account.';
const maxDays = 3660;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const day = value => String(value).slice(0, 10);
const validDate = value => isoDate.test(value) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const utcDay = date => date.toISOString().slice(0, 10);

export function validatePeriod(from, to, today = utcDay(new Date())) {
  if (!validDate(from) || !validDate(to)) throw new RangeError('Choose valid start and end dates.');
  if (from > to) throw new RangeError('The start date must be on or before the end date.');
  if (to > today) throw new RangeError('The end date cannot be in the future.');
  if ((Date.parse(to) - Date.parse(from)) / 86400000 > maxDays) throw new RangeError('Choose a period of up to ten years.');
  return { from, to };
}

// Dates are compared as UTC calendar days of each trade's execution time.
export function buildStatement(trades, period) {
  const { from, to } = validatePeriod(period.from, period.to, period.today);
  const before = trades.filter(trade => utcDay(new Date(trade.executed_at)) < from);
  const through = trades.filter(trade => utcDay(new Date(trade.executed_at)) <= to);
  const activity = through.filter(trade => utcDay(new Date(trade.executed_at)) >= from)
    .sort((a, b) => Date.parse(a.executed_at) - Date.parse(b.executed_at) || String(a.id ?? '').localeCompare(String(b.id ?? '')));
  const opening = summarizeRecordedTrades(before);
  const closing = summarizeRecordedTrades(through);
  const currencies = [...new Set([...opening.currencies, ...closing.currencies, ...activity.map(trade => trade.currency.trim())])].sort();
  const totals = currencies.map(currency => {
    const rows = activity.filter(trade => trade.currency.trim() === currency);
    const gross = side => rows.filter(trade => trade.side === side).reduce((sum, trade) => sum + Number(trade.units) * Number(trade.unit_price), 0);
    return {
      currency,
      trades: rows.length,
      bought: gross('buy'),
      sold: gross('sell'),
      fees: rows.reduce((sum, trade) => sum + Number(trade.trade_fees ?? 0), 0),
      realized: (closing.realized.get(currency) || 0) - (opening.realized.get(currency) || 0),
      openingCost: opening.open.filter(row => row.currency === currency).reduce((sum, row) => sum + row.cost, 0),
      closingCost: closing.open.filter(row => row.currency === currency).reduce((sum, row) => sum + row.cost, 0),
      incomplete: closing.incomplete.has(currency)
    };
  });
  return { from, to, activity, opening: opening.open, closing: closing.open, totals };
}

// Spreadsheet formula injection: text cells that start with = + - @ or a control character are prefixed with '.
const csvCell = value => {
  if (typeof value === 'number') return Number.isFinite(value) ? String(Math.round(value * 1e8) / 1e8) : '';
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const csvLine = cells => cells.map(csvCell).join(',');

export function statementCsv(statement, { holder = '', generatedAt = new Date() } = {}) {
  const lines = [
    csvLine(['Kete statement of recorded activity']),
    csvLine(['Account holder', holder]),
    csvLine(['Period (UTC)', `${statement.from} to ${statement.to}`]),
    csvLine(['Generated', generatedAt.toISOString()]),
    csvLine(['Notice', statementNotice]),
    '',
    csvLine(['Summary']),
    csvLine(['Currency', 'Trades', 'Bought (gross)', 'Sold (gross)', 'Fees', 'Realized result (weighted average cost)', 'Opening cost basis', 'Closing cost basis', 'Complete records']),
    ...statement.totals.map(row => csvLine([row.currency, row.trades, row.bought, row.sold, row.fees, row.realized, row.openingCost, row.closingCost, row.incomplete ? 'No - earlier purchases missing' : 'Yes'])),
    '',
    csvLine(['Activity']),
    csvLine(['Executed at (UTC)', 'Side', 'Symbol', 'Instrument', 'Exchange', 'Asset class', 'Units', 'Unit price', 'Gross value', 'Fees', 'Currency', 'Note']),
    ...statement.activity.map(trade => csvLine([new Date(trade.executed_at).toISOString(), trade.side, trade.symbol, trade.instrument_name, trade.exchange || '', trade.asset_type,
      Number(trade.units), Number(trade.unit_price), Number(trade.units) * Number(trade.unit_price), Number(trade.trade_fees ?? 0), trade.currency.trim(), trade.note || ''])),
    '',
    csvLine(['Closing positions']),
    csvLine(['Symbol', 'Instrument', 'Exchange', 'Asset class', 'Units', 'Average cost per unit', 'Cost basis', 'Currency']),
    ...statement.closing.map(row => csvLine([row.symbol, row.name, row.exchange, row.asset, row.units, row.averageCost, row.cost, row.currency]))
  ];
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// escape must HTML-escape any value.
export function statementMarkup(statement, { holder = '', generatedAt = new Date(), escape: esc, money }) {
  const units = value => esc(Number(Number(value).toFixed(8)).toLocaleString(undefined, { maximumFractionDigits: 8 }));
  const positions = rows => rows.length
    ? `<table class="investor-table"><thead><tr><th scope="col">Instrument</th><th scope="col">Units</th><th scope="col">Avg. cost / unit</th><th scope="col">Cost basis</th></tr></thead><tbody>${rows.map(row => `<tr><td><strong>${esc(row.symbol)}</strong><small>${esc(row.name)} · ${esc(row.exchange)}</small></td><td>${units(row.units)}</td><td>${esc(money(row.averageCost, row.currency))}</td><td>${esc(money(row.cost, row.currency))}</td></tr>`).join('')}</tbody></table>`
    : '<p class="health-note">No open positions.</p>';
  return `<article class="account-statement" aria-labelledby="statementTitle">
    <header class="statement-head"><div><span class="investor-kicker">KETE · STATEMENT OF RECORDED ACTIVITY</span><h2 id="statementTitle">${esc(statement.from)} to ${esc(statement.to)}</h2></div>
      <dl><dt>Account holder</dt><dd>${esc(holder || 'Not provided')}</dd><dt>Generated</dt><dd>${esc(generatedAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</dd><dt>Dates</dt><dd>UTC calendar days</dd></dl></header>
    <p class="statement-notice">${esc(statementNotice)}</p>
    <h3>Summary by currency</h3>
    ${statement.totals.length ? `<table class="investor-table"><thead><tr><th scope="col">Currency</th><th scope="col">Trades</th><th scope="col">Bought</th><th scope="col">Sold</th><th scope="col">Fees</th><th scope="col">Realized result</th><th scope="col">Closing cost basis</th></tr></thead><tbody>
      ${statement.totals.map(row => `<tr><th scope="row">${esc(row.currency)}</th><td>${esc(row.trades)}</td><td>${esc(money(row.bought, row.currency))}</td><td>${esc(money(row.sold, row.currency))}</td><td>${esc(money(row.fees, row.currency))}</td><td>${row.incomplete ? 'Needs earlier purchase records' : esc(money(row.realized, row.currency))}</td><td>${esc(money(row.closingCost, row.currency))}</td></tr>`).join('')}
    </tbody></table><p class="statement-small">Realized results use weighted average cost after recorded fees, matching your portfolio totals. Gross values exclude fees.</p>` : '<p class="health-note">No recorded trades in or before this period.</p>'}
    <h3>Opening positions (start of ${esc(statement.from)})</h3>${positions(statement.opening)}
    <h3>Activity</h3>
    ${statement.activity.length ? `<table class="investor-table"><thead><tr><th scope="col">Date</th><th scope="col">Instrument</th><th scope="col">Side</th><th scope="col">Units</th><th scope="col">Unit price</th><th scope="col">Gross value</th><th scope="col">Fees</th></tr></thead><tbody>
      ${statement.activity.map(trade => { const currency = trade.currency.trim(); return `<tr><td>${esc(day(new Date(trade.executed_at).toISOString()))}</td><td><strong>${esc(trade.symbol)}</strong><small>${esc(trade.instrument_name)} · ${esc(trade.exchange || 'Unknown')}</small></td><td>${esc(trade.side.toUpperCase())}</td><td>${units(trade.units)}</td><td>${esc(money(Number(trade.unit_price), currency))}</td><td>${esc(money(Number(trade.units) * Number(trade.unit_price), currency))}</td><td>${esc(money(Number(trade.trade_fees ?? 0), currency))}</td></tr>`; }).join('')}
    </tbody></table>` : '<p class="health-note">No trades recorded in this period.</p>'}
    <h3>Closing positions (end of ${esc(statement.to)})</h3>${positions(statement.closing)}
  </article>`;
}

// trades: the investor's recorded trades. download(filename, text) saves a file; print() opens the print dialog.
export function mountStatement(host, { trades, holder, escape: esc, money, download, print, today = utcDay(new Date()) }) {
  const yearStart = today.slice(0, 4) + '-01-01';
  host.innerHTML = `<section class="investor-panel statement-panel" aria-labelledby="statementPanelTitle">
    <div class="investor-panel-head"><div><span class="investor-kicker">DOCUMENTS</span><h2 id="statementPanelTitle">Account statement</h2></div></div>
    <p class="investor-panel-copy">Create a dated statement of the trades you recorded. Save it as a PDF from the print dialog, or download a CSV for a spreadsheet.</p>
    <form class="planning-form statement-form" data-preserve="statement" novalidate>
      <div class="planning-fields">
        <label>From<input name="from" type="date" required value="${esc(yearStart)}" max="${esc(today)}"></label>
        <label>To<input name="to" type="date" required value="${esc(today)}" max="${esc(today)}"></label>
      </div>
      <div class="provider-actions"><button class="investor-primary" type="submit">Show statement</button>
        <button class="investor-quiet" type="button" data-statement-print disabled>Print or save as PDF</button>
        <button class="investor-quiet" type="button" data-statement-csv disabled>Download CSV</button></div>
    </form>
    <p class="verification-status" data-statement-status role="status" aria-live="polite"></p>
    <div data-statement-output data-preserve-shown="statement"></div>
  </section>`;
  const form = host.querySelector('form');
  const status = host.querySelector('[data-statement-status]');
  const output = host.querySelector('[data-statement-output]');
  const printButton = host.querySelector('[data-statement-print]');
  const csvButton = host.querySelector('[data-statement-csv]');
  let current = null;
  let generatedAt = null;
  const reset = () => { current = null; printButton.disabled = true; csvButton.disabled = true; output.replaceChildren(); };
  form.addEventListener('input', () => { if (current) { reset(); status.textContent = 'Dates changed. Show the statement again.'; } });
  form.addEventListener('submit', event => {
    event.preventDefault();
    try { current = buildStatement(trades, { from: form.elements.from.value, to: form.elements.to.value, today }); }
    catch (error) { reset(); status.textContent = error.message; return; }
    generatedAt = new Date();
    output.innerHTML = statementMarkup(current, { holder, generatedAt, escape: esc, money });
    printButton.disabled = false;
    csvButton.disabled = false;
    status.textContent = `Statement ready: ${current.activity.length} trade${current.activity.length === 1 ? '' : 's'} in this period.`;
  });
  printButton.addEventListener('click', () => { if (current) print(); });
  csvButton.addEventListener('click', () => {
    if (!current) return;
    download(`kete-statement-${current.from}-to-${current.to}.csv`, statementCsv(current, { holder, generatedAt }));
    status.textContent = 'CSV downloaded.';
  });
}
