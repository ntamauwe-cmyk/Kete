import { coachingEnabled, myStocksDecline, sellPrompt, sellPromptMarkup, setCoaching } from './sell-coaching.js';
import { mountInstrumentPicker } from './instrument-picker.js';
import { mountChartWorkspace } from './chart-workspace.js';
import { mountAlpacaOrders } from './alpaca-orders.js';
import './chart-workspace.css';
import './alpaca-orders.css';

const checks = {
  hosted_live: 'Hosted Live approval and enabled scopes',
  market_data: 'Market data display and redistribution rights',
  custody_funding: 'Licensed broker, custodian and direct funding instructions',
  kyc: 'Investor verification and eligibility',
  acceptance: 'Sandbox acceptance scenarios',
  reconciliation: 'Cash and custody reconciliation sign-off',
  operations: 'Webhook verification, monitoring and incident response',
  pilot: 'Controlled pilot limits and launch approval'
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (value, currency = 'USD') => value == null ? '—' : new Intl.NumberFormat('en', {
  style: 'currency', currency: /^[A-Z]{3}$/.test(currency ?? '') ? currency : 'USD'
}).format(value);
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString() : '—';
const percent = value => Number.isFinite(value) ? value.toFixed(2) + '%' : '—';

function table(headers, rows, empty, actions) {
  if (!rows.length) return `<p>${empty}</p>`;
  return `<div class="investor-table-wrap"><table class="investor-table provider-table"><thead><tr>
    ${headers.map(name => `<th scope="col">${name}</th>`).join('')}${actions ? '<th scope="col">Actions</th>' : ''}
    </tr></thead><tbody>${rows.map((row, index) => `<tr>${row.map(value => `<td>${esc(value ?? '—')}</td>`).join('')}${actions ? '<td>' + actions(index) + '</td>' : ''}</tr>`).join('')}</tbody>
  </table></div>`;
}

function performanceHistoryView(history) {
  if (!history.length) return '<p>MyStocks will show performance history after it records comparable daily valuations.</p>';
  const firstTime = Date.parse(history[0].timestamp);
  const span = Date.parse(history.at(-1).timestamp) - firstTime;
  const returns = history.map(point => point.returnPercent).filter(Number.isFinite);
  const low = Math.min(0, ...returns);
  const high = Math.max(0, ...returns);
  const height = high - low || 1;
  const y = value => 16 + (high - value) / height * 104;
  let drawing = false;
  const trace = history.map(point => {
    if (!Number.isFinite(point.returnPercent)) {
      drawing = false;
      return '';
    }
    const x = 16 + (Date.parse(point.timestamp) - firstTime) / span * 608;
    const command = drawing ? 'L' : 'M';
    drawing = true;
    return `${command}${x.toFixed(2)},${y(point.returnPercent).toFixed(2)}`;
  }).join(' ');
  const recent = history.slice(-30).reverse().map(row => [
    time(row.timestamp), money(row.equity), money(row.cashFlow), money(row.pnl), percent(row.returnPercent)
  ]);
  return `<p>Time-weighted return from MyStocks’ opening valuation. Deposits and withdrawals are tracked as cash flows.</p>
    ${returns.length >= 2 ? `<figure class="provider-performance-plot">
      <svg viewBox="0 0 640 136" aria-hidden="true">
        <line class="provider-performance-zero" x1="16" x2="624" y1="${y(0)}" y2="${y(0)}"/>
        <path d="${trace}"/>
      </svg>
      <figcaption><span>${esc(time(history[0].timestamp))}</span><span>${esc(time(history.at(-1).timestamp))}</span></figcaption>
    </figure>` : ''}
    <details class="provider-performance-records">
      <summary>View ${recent.length} most recent valuations</summary>
      ${table(['Valuation time', 'Equity', 'Net cash flow', 'Daily gain or loss', 'Cumulative return'], recent, '')}
    </details>`;
}

function serviceNotice(service) {
  if (!service || service.state === 'operational') return '';
  return `<p class="provider-service-notice provider-service-${esc(service.state)}" role="status">${esc(service.message)}</p>`;
}

function snapshotView(data) {
  return serviceNotice(data.service) + accountView(data);
}

function accountView(data) {
  if (!data.account) return `<section class="investor-panel provider-section"><h2>Open a test account</h2>
    <p>MyStocks creates a virtual investing account for this Kete administrator.</p>
    <button type="button" class="investor-primary" data-provider-action="create">Open MyStocks test account</button></section>`;
  const orders = data.orders.map(o => [o.symbol, o.id, o.side, o.units, o.filled, o.execution, o.settlement, money(o.fee), money(o.total), time(o.placedAt)]);
  const holdings = data.holdings.map(p => {
    const gain = p.valued ? p.gainUsd : null;
    const percentage = gain !== null && p.investedUsd > 0 ? ' (' + (gain / p.investedUsd * 100).toFixed(2) + '%)' : '';
    return [p.symbol, p.units, money(p.valued ? p.localPrice : null, p.currency), money(p.valued ? p.valueUsd : null),
      money(gain) + percentage, time(p.asOf) + (p.stale ? ' · Stale' : '')];
  });
  const proof = data.reconciliation;
  const differences = proof.lines.map(row => [row.symbol, row.reportedUnits, row.netFilledUnits, row.difference]);
  const valuation = data.valuation;
  const performance = data.performance?.daily;
  const overall = data.performance?.overall;
  const settlements = data.balances.settlements?.map(row => [
    row.symbol || '—', row.exchange || '—', money(row.amount), row.settlesOn.slice(0, 10)
  ]);
  const valuationMessage = valuation.state === 'matched'
    ? 'Cash and holdings match the MyStocks account total.'
    : valuation.state === 'difference'
      ? 'The calculated account value differs from the MyStocks records. Refresh to compare again.'
      : 'Some cash or holding values are missing. The account total is awaiting reconciliation.';
  return `<div class="provider-broker-grid">
    <section class="investor-panel provider-section">
      <h2>Test account</h2>
      <dl class="provider-balances">
        <div><dt>Reconciled account value</dt><dd>${money(valuation.state === 'matched' ? valuation.calculatedTotal : null)}</dd></div>
        <div><dt>Virtual cash</dt><dd>${money(data.balances.cash)}</dd></div>
        <div><dt>Holdings value</dt><dd>${money(valuation.holdingsValue)}</dd></div>
        <div><dt>Buying power</dt><dd>${money(data.balances.buyingPower)}</dd></div>
        <div><dt>Unsettled proceeds</dt><dd>${money(data.balances.unsettled)}</dd></div>
        <div><dt>Available to withdraw</dt><dd>${money(data.balances.withdrawable)}</dd></div>
        <div><dt>Locked in open buy orders</dt><dd>${money(data.balances.pendingBuyEscrow)}</dd></div>
      </dl>
      <p>${valuationMessage} ${valuation.pricedHoldings} of ${data.holdings.length} holdings valued.${valuation.staleHoldings ? ' Some valuations use stale prices.' : ''}</p>
      ${valuation.state === 'difference' ? `<p>Calculated ${money(valuation.calculatedTotal)} · MyStocks reported ${money(valuation.reportedTotal)}</p>` : ''}
      <p>Account status · ${esc(data.account.status || 'Unknown')}</p>
      <div class="provider-actions">
        <button type="button" class="investor-primary" data-provider-action="credit">Credit $1,000 in virtual funds</button>
        <button type="button" class="investor-quiet" data-provider-action="snapshot">Refresh</button>
      </div>
      <p class="provider-note">One virtual credit per UTC day.</p>
    </section>
    <section class="investor-panel provider-section">
      <h2>Place a test order</h2>
      <div data-order-picker></div>
      <form class="provider-form" data-provider-form="quote">
        <p class="provider-selection" data-order-selection>Select a stock above.</p>
        <input name="symbol" type="hidden">
        <label>Side<select name="side"><option value="BUY">Buy</option><option value="SELL">Sell</option></select></label>
        <label>Whole units<input name="units" type="number" min="1" max="1000000" step="1" value="1" required></label>
        <button type="submit" class="investor-primary" disabled>Get MyStocks quote</button>
      </form>
      <div data-provider-quote></div>
    </section>
  </div>
  <section class="investor-panel provider-section">
    <h2>Cash settlements</h2>
    ${settlements
      ? table(['Symbol', 'Exchange', 'Proceeds', 'Settlement date'], settlements, 'No scheduled settlements reported.')
      : '<p>Settlement dates are unavailable from MyStocks.</p>'}
  </section>
  <section class="investor-panel provider-section">
    <h2>Daily gain or loss</h2>
    ${performance ? `
      <dl class="provider-balances">
        <div><dt>Investment gain or loss</dt><dd>${money(performance.pnl)}</dd></div>
        <div><dt>Cash-flow-adjusted return</dt><dd>${performance.returnPercent === null ? '—' : performance.returnPercent.toFixed(2) + '%'}</dd></div>
        <div><dt>Net deposits and withdrawals</dt><dd>${money(performance.cashFlow)}</dd></div>
      </dl>
      <p>MyStocks valuation window ${esc(time(performance.start))} → ${esc(time(performance.end))}. Deposits and withdrawals are excluded from investment results.</p>
    ` : `<p>${data.performance?.available
      ? 'The latest gain or loss needs two consistent daily valuations from MyStocks.'
      : 'MyStocks daily performance is unavailable. Refresh to check again.'}</p>`}
  </section>
  <section class="investor-panel provider-section">
    <h2>Overall gain or loss</h2>
    ${overall ? `
      <dl class="provider-balances">
        <div><dt>Investment gain or loss</dt><dd>${money(overall.pnl)}</dd></div>
        <div><dt>Time-weighted return</dt><dd>${overall.returnPercent === null ? '—' : overall.returnPercent.toFixed(2) + '%'}</dd></div>
        <div><dt>Net deposits and withdrawals</dt><dd>${money(overall.cashFlow)}</dd></div>
      </dl>
      <p>Available MyStocks history ${esc(time(overall.start))} → ${esc(time(overall.end))}.</p>
    ` : '<p>Overall gain or loss appears once MyStocks has comparable opening and closing values.</p>'}
  </section>
  <section class="investor-panel provider-section">
    <h2>Investment performance</h2>
    ${performanceHistoryView(data.performance?.history ?? [])}
  </section>
  <section class="investor-panel provider-section"><h2>Test orders</h2>
    ${table(['Symbol', 'Order', 'Side', 'Units', 'Filled', 'Execution', 'Settlement', 'Fee', 'Total', 'Submitted'], orders, 'Test orders appear here.')}
  </section>
  <section class="investor-panel provider-section"><h2>Test holdings</h2>
    ${table(['Symbol', 'Units', 'Local price', 'Value (USD)', 'Unrealized gain/loss', 'Price timestamp'], holdings, 'Test positions appear here.')}
  </section>
  <section class="investor-panel provider-section">
    <h2>Asset allocation</h2>
    ${valuation.allocation.length ? `<p>Share of the reconciled USD account value, including virtual cash.</p>
      ${valuation.allocation.map(({ asset, valueUsd, percent }) => `
        <div class="portfolio-allocation-row">
          <strong>${esc(asset)} · ${money(valueUsd)}</strong>
          <progress value="${percent}" max="100" aria-label="${esc(asset)}"></progress>
          <span>${percent.toFixed(1)}%</span>
        </div>`).join('')}` : '<p>Allocation appears when cash and holdings form a positive, reconciled account value.</p>'}
  </section>
  <section class="investor-panel provider-section"><h2>Portfolio reconciliation</h2>
    <p><strong>${esc(proof.state)}</strong> · MyStocks holdings compared with net executed units.</p>
    ${table(['Symbol', 'Reported units', 'Net filled units', 'Difference'], differences, 'Run a simulated buy or sell to generate order records.')}
    <p class="provider-note">Checked ${esc(time(data.checkedAt))}. Live cash and custody reconciliation requires broker and custodian statements.</p>
  </section>`;
}

function coachingStorage() {
  try { return window.localStorage; } catch { return null; }
}

// Neutral questions for a sell quote after a MyStocks-reported loss. They sit beside, never in front of, the confirm button.
function sellCoaching(q, holdings) {
  if (q.side !== 'SELL') return '';
  const holding = holdings.find(row => row.symbol === q.symbol);
  const prompt = sellPrompt(myStocksDecline(holding));
  const enabled = coachingEnabled(coachingStorage());
  return prompt || !enabled ? `<div data-mystocks-coaching>${sellPromptMarkup(prompt, { enabled, escape: esc })}</div>` : '';
}

function quoteView(q, holdings = []) {
  const unavailable = q.side === 'BUY' ? 'MyStocks reports insufficient virtual buying power.' :
    q.heldUnits === null ? 'MyStocks did not confirm units available to sell.' :
      `MyStocks reported ${q.heldUnits} units held and did not approve this sell quote.`;
  return `<section class="provider-quote"><h3>${q.side === 'BUY' ? 'Buy' : 'Sell'} ${esc(q.units)} · ${esc(q.symbol)}</h3>
    <dl class="provider-balances">
      <div><dt>Per unit</dt><dd>${money(q.unitPrice, q.currency)}</dd></div>
      <div><dt>MyStocks fee</dt><dd>${money(q.feeUsd)}</dd></div>
      <div><dt>${q.side === 'BUY' ? 'Total cost' : 'Estimated proceeds'}</dt><dd>${money(q.amountUsd)}</dd></div>
    </dl>
    <p class="provider-note">Delayed quote · ${esc(time(q.asOf))} · expires ${esc(time(q.expiresAt))}.${q.stale ? ' MyStocks marked this price stale.' : ''}</p>
    ${sellCoaching(q, holdings)}
    ${q.confirmation ? '<button type="button" class="investor-primary" data-provider-action="submit">Confirm simulated order</button>' :
      `<p class="negative">${esc(unavailable)}</p>`}
  </section>`;
}

function checklistView(records) {
  const byKey = new Map(records.map(row => [row.check_key, row]));
  return Object.entries(checks).map(([key, name]) => {
    const row = byKey.get(key);
    const current = row?.status || 'pending';
    const options = [['pending', 'Pending'], ['in_progress', 'In progress'], ['complete', 'Evidence recorded']];
    return `<form class="onboarding-row" data-provider-form="check" data-check="${key}">
      <h3>${name}</h3>
      <label>Status<select name="status">${options.map(([value, label]) => `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <label>Evidence or reference<input name="evidence" maxlength="1000" value="${esc(row?.evidence)}"></label>
      <button class="investor-quiet" type="submit">Save</button>
    </form>`;
  }).join('');
}

export function mountProviderWorkspace(host, { isAdmin, signedIn, sandbox, alpaca, requestHeaders, alpacaOrders }) {
  host.innerHTML = `<section class="investor-page provider-workspace">
    <header class="investor-heading"><div><h1>Markets &amp; providers</h1>
    <p>US market prices from Alpaca and African market test orders through MyStocks.</p></div>
    ${isAdmin ? '<button type="button" class="investor-quiet" data-view="research">Company research</button>' : ''}</header>
    <section class="investor-panel provider-section" aria-labelledby="alpaca-heading">
      <h2 id="alpaca-heading">Alpaca · US paper market</h2>
      ${isAdmin ? `<p>IEX prices for stocks and ETFs in the connected paper account.</p>
        <form class="provider-form" data-provider-form="alpaca">
          <label>Company, fund or ticker<input type="search" name="search" maxlength="80" autocomplete="off" placeholder="Search US instruments"></label>
          <button class="investor-quiet" type="submit">Search or refresh</button>
        </form>
        <div data-alpaca-results aria-live="polite"></div>
        <div data-alpaca-chart></div>` : `<p>The Alpaca paper account owner can view US prices here.</p>
        ${signedIn ? '' : '<a class="investor-primary" href="#signin" data-action="account">Sign in</a>'}`}
    </section>
    ${isAdmin ? '<div data-alpaca-orders></div>' : ''}
    <section aria-labelledby="mystocks-heading">
      <div class="provider-source-heading"><div><h2 id="mystocks-heading">MyStocks Africa · Sandbox</h2>
      <p>Test orders and portfolio activity use virtual funds.</p></div>
      ${isAdmin ? '<a class="investor-quiet" href="https://partners.mystocks.africa/partners/sandbox">Partner console ↗</a>' : ''}</div>
      ${isAdmin ? `<p data-provider-status class="provider-status" role="status" aria-live="polite"></p>
        <section class="investor-panel provider-section" data-provider-recovery hidden>
          <h3>Check a pending response</h3><p data-pending-order></p>
          <button type="button" class="investor-quiet" data-provider-action="lookup">Check order status</button>
        </section>
        <div data-provider-content><p>Loading MyStocks test account…</p></div>` :
        '<p>The test workspace is available to Kete administrators.</p>'}
    </section>
    </section>`;
  if (!isAdmin) return;

  const view = host.querySelector('.provider-workspace');
  const content = view.querySelector('[data-provider-content]');
  const status = view.querySelector('[data-provider-status]');
  const recovery = view.querySelector('[data-provider-recovery]');
  const alpacaForm = view.querySelector('[data-provider-form="alpaca"]');
  const alpacaResults = view.querySelector('[data-alpaca-results]');
  const chartHost = view.querySelector('[data-alpaca-chart]');
  const paperHost = view.querySelector('[data-alpaca-orders]');
  const chart = mountChartWorkspace(chartHost, { requestHeaders });
  const paperTicket = mountAlpacaOrders(paperHost, { request: alpacaOrders });
  let instruments = [];
  let quote = null;
  let busy = false;
  let quoteFormVersion = 0;
  let pendingOrder = null;
  let holdings = [];

  const message = (text, error = false) => {
    status.textContent = text;
    status.classList.toggle('negative', error);
  };

  function showPending(order) {
    pendingOrder = order;
    recovery.hidden = !order;
    recovery.querySelector('[data-pending-order]').textContent = order
      ? `${order.symbol} · ${order.reference}` : '';
  }

  async function run(action, fields = {}, button) {
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    let order;
    message('Contacting MyStocks…');
    try {
      if (action === 'quote') {
        const version = quoteFormVersion;
        const target = content.querySelector('[data-provider-quote]');
        target.replaceChildren();
        const nextQuote = await sandbox({ action, ...fields });
        if (version !== quoteFormVersion) {
          message('Order details changed. Get a quote for the updated order.');
          return;
        }
        quote = nextQuote;
        target.innerHTML = quoteView(quote, holdings);
        if (nextQuote.confirmation) window.setTimeout(() => {
          if (quote !== nextQuote || !target.isConnected) return;
          quote = null;
          target.querySelector('[data-provider-action="submit"]')?.remove();
          message('The quote expired. Get a new quote to review the latest price.');
        }, Math.max(0, nextQuote.expiresAt - Date.now()));
        message('Quote received.');
        return;
      }
      if (action === 'submit') {
        if (!quote?.confirmation) throw new Error('Get a fresh quote to continue.');
        const { confirmation, symbol, reference } = quote;
        quote = null;
        content.querySelector('[data-provider-quote]').replaceChildren();
        try {
          order = (await sandbox({ action, confirmation })).order;
        } catch (error) {
          if (!error.status || error.status >= 500 || error.code === 'ORDER_UNCONFIRMED') showPending({ symbol, reference });
          throw error;
        }
      }
      if (action === 'lookup') {
        if (!pendingOrder) return;
        order = (await sandbox({ action, ...pendingOrder })).order;
        if (!order) {
          message('MyStocks has not reported this reference in recent orders. Check again shortly.');
          return;
        }
        showPending(null);
      }
      if (action === 'credit') await sandbox({ action });
      quote = null;
      const snapshot = await sandbox({ action: action === 'create' ? 'create' : 'snapshot' });
      content.innerHTML = snapshotView(snapshot);
      holdings = Array.isArray(snapshot.holdings) ? snapshot.holdings : [];
      const picker = content.querySelector('[data-order-picker]');
      if (picker) {
        const form = content.querySelector('[data-provider-form="quote"]');
        mountInstrumentPicker(picker, {
          stockOnly: true,
          lookup: params => sandbox({ action: 'catalog', orderable: true, ...params }),
          choose: item => {
            quoteFormVersion++;
            quote = null;
            content.querySelector('[data-provider-quote]').replaceChildren();
            form.elements.symbol.value = item.symbol;
            form.querySelector('[data-order-selection]').textContent =
              [item.name || item.symbol, item.symbol, item.exchange || item.exchangeMic].filter(Boolean).join(' · ');
            form.querySelector('[type="submit"]').disabled = false;
          }
        });
      }
      message(order ? 'Order ' + order.id + ' · ' + (order.execution || 'Received') :
        action === 'credit' ? 'Virtual balance refreshed.' : 'MyStocks records refreshed.');
    } catch (error) {
      message((order ? 'Order ' + order.id + ' received. ' : '') + error.message, true);
      if (action === 'snapshot' && !content.querySelector('button')) {
        content.innerHTML = '<button class="investor-quiet" type="button" data-provider-action="snapshot">Retry MyStocks connection</button>';
      }
    } finally {
      busy = false;
      if (button) button.disabled = false;
    }
  }

  view.addEventListener('click', event => {
    const toggle = event.target.closest('[data-mystocks-coaching] [data-coaching-toggle]');
    if (toggle && quote) {
      setCoaching(coachingStorage(), toggle.dataset.coachingToggle === 'on');
      const area = toggle.closest('[data-mystocks-coaching]');
      area.innerHTML = sellPromptMarkup(sellPrompt(myStocksDecline(holdings.find(row => row.symbol === quote.symbol))), { enabled: coachingEnabled(coachingStorage()), escape: esc });
      return;
    }
    const button = event.target.closest('[data-provider-action]');
    if (button) run(button.dataset.providerAction, {}, button);
  });
  view.addEventListener('input', event => {
    if (!event.target.closest('[data-provider-form="quote"]')) return;
    quoteFormVersion++;
    quote = null;
    content.querySelector('[data-provider-quote]')?.replaceChildren();
  });
  async function loadAlpaca() {
    const button = alpacaForm.querySelector('button[type="submit"]');
    if (button.disabled) return;
    const fields = new FormData(alpacaForm);
    alpacaResults.textContent = 'Loading Alpaca prices…';
    button.disabled = true;
    try {
      const data = await alpaca(fields.get('search'));
      instruments = data.instruments;
      const rows = instruments.map(item => [
        item.symbol, item.name, item.exchange, money(item.price), item.changePct == null ? '—' :
          (item.changePct > 0 ? '+' : '') + item.changePct.toFixed(2) + '%', time(item.asOf)
      ]);
      alpacaResults.innerHTML = table(['Ticker', 'Company or fund', 'Exchange', 'Last IEX price', 'Change vs prior close', 'Price timestamp'],
        rows, 'No US instruments match this search.', index => {
          const symbol = esc(instruments[index].symbol);
          return `<div class="provider-actions">
            <button type="button" class="investor-quiet" data-select-chart="${index}" aria-label="Chart for ${symbol}">Chart</button>
            <button type="button" class="investor-quiet" data-select-paper="${index}" aria-label="Paper trade ${symbol}">Paper trade</button>
          </div>`;
        });
      if (instruments.length) chart.selectInstrument(instruments[0]);
      else chart.clear();
    } catch (error) {
      alpacaResults.textContent = error.message;
      chart.clear();
    }
    finally { button.disabled = false; }
  }

  alpacaForm.addEventListener('submit', event => {
    event.preventDefault();
    loadAlpaca();
  });
  alpacaResults.addEventListener('click', event => {
    const chartButton = event.target.closest('[data-select-chart]');
    const tradeButton = event.target.closest('[data-select-paper]');
    if (chartButton) {
      chart.selectInstrument(instruments[Number(chartButton.dataset.selectChart)]);
      chartHost.scrollIntoView({ block: 'nearest' });
    }
    if (tradeButton) {
      paperTicket.select(instruments[Number(tradeButton.dataset.selectPaper)]);
      paperHost.scrollIntoView({ block: 'nearest' });
    }
  });
  view.addEventListener('submit', event => {
    const form = event.target;
    if (form.dataset.providerForm !== 'quote') return;
    event.preventDefault();
    const fields = new FormData(form);
    run('quote', { symbol: fields.get('symbol'), side: fields.get('side'), units: Number(fields.get('units')) },
      form.querySelector('button[type="submit"]'));
  });
  loadAlpaca();
  run('snapshot');
}

export function mountLaunchChecks(host, { loadChecks, saveCheck }) {
  host.innerHTML = `<section class="investor-page provider-workspace">
    <header class="investor-heading"><div><h1>Provider launch checks</h1>
    <p>Record the evidence required for a controlled MyStocks launch.</p></div></header>
    <section class="investor-panel provider-section">
      <p data-operations-status class="provider-status" role="status" aria-live="polite"></p>
      <div data-provider-checks>Loading readiness records…</div>
    </section></section>`;
  const view = host.querySelector('.provider-workspace');
  const status = view.querySelector('[data-operations-status]');
  const checklist = view.querySelector('[data-provider-checks]');
  const message = (text, error = false) => {
    status.textContent = text;
    status.classList.toggle('negative', error);
  };
  checklist.addEventListener('submit', async event => {
    const form = event.target;
    if (form.dataset.providerForm !== 'check') return;
    event.preventDefault();
    const fields = new FormData(form);
    const button = form.querySelector('button[type="submit"]');
    const evidence = String(fields.get('evidence')).trim();
    const state = fields.get('status');
    if (state === 'complete' && !evidence) {
      message('Add an evidence reference before marking this check complete.', true);
      return;
    }
    button.disabled = true;
    try {
      await saveCheck(form.dataset.check, state, evidence);
      message('Readiness record saved.');
    } catch (error) { message(error.message, true); }
    finally { button.disabled = false; }
  });
  loadChecks().then(rows => { checklist.innerHTML = checklistView(rows); }).catch(() => {
    checklist.textContent = 'Readiness records could not be loaded. Refresh this page to retry.';
  });
}
