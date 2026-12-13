// Practice: learn to invest with practice money at MyStocks' delayed prices. Every trade shows when its
// price was observed. Kete Plus (billed by Paystack) removes the free monthly limit.
import { mountInstrumentPicker } from './instrument-picker.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (value, currency = 'USD') => value == null || !Number.isFinite(Number(value)) ? '—' : new Intl.NumberFormat('en', {
  style: 'currency', currency: /^[A-Z]{3}$/.test(currency ?? '') ? currency : 'USD'
}).format(Number(value));
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString() : '—';

export function practiceNotice() {
  return `<p class="invest-mode" role="note"><strong>Practice money.</strong> Nothing here is real: no money moves and no order
    goes to a broker. Trades fill at MyStocks' latest delayed price, which may be up to 15 minutes old or from the last close.</p>`;
}

export function plusCard(limits, billing) {
  if (limits.plus) return `<section class="investor-panel practice-plus"><span class="investor-kicker">KETE PLUS</span>
    <h2>Kete Plus is active</h2><p>Unlimited practice trades and a daily reset.${billing?.periodEnd ? ' Paid until ' + esc(new Date(billing.periodEnd).toLocaleDateString()) + '.' : ''}</p>
    ${billing?.status ? '<button type="button" class="investor-quiet" data-practice-billing="manage">Manage subscription</button>' : ''}</section>`;
  const price = billing?.plan ? `${money(billing.plan.amount, billing.plan.currency)} per ${esc(billing.plan.interval === 'annually' ? 'year' : billing.plan.interval === 'monthly' ? 'month' : billing.plan.interval)}` : '';
  return `<section class="investor-panel practice-plus"><span class="investor-kicker">KETE PLUS</span>
    <h2>Practise without limits</h2>
    <p>Free practice includes ${esc(limits.freeTradesPerMonth)} trades a month and one reset every 30 days. You have used ${esc(limits.tradesThisMonth)} this month.</p>
    ${limits.billing && billing?.plan ? `<p><strong>${price}</strong> · unlimited practice trades and a daily reset. Paid securely through Paystack; cancel any time.</p>
      <button type="button" class="investor-primary" data-practice-billing="subscribe">Get Kete Plus</button>`
      : '<p class="provider-note">Kete Plus is coming soon.</p>'}
  </section>`;
}

export function practiceMarkup(data) {
  const { account, positions = [], trades = [] } = data;
  const change = account.totalUsd === null ? null : account.totalUsd - account.startingUsd;
  const positionRows = positions.map(line => `<tr><td><strong>${esc(line.symbol)}</strong><small>${esc(line.name || '')}</small></td>
    <td>${esc(line.units)}</td><td>${money(line.costUsd)}</td><td>${line.localPrice === null ? '—' : money(line.localPrice, line.currency)}</td>
    <td>${money(line.valueUsd)}</td><td>${esc(time(line.observedAt))}</td></tr>`).join('');
  const tradeRows = trades.map(trade => `<tr><td>${esc(time(trade.executedAt))}</td><td>${trade.side === 'SELL' ? 'Sell' : 'Buy'}</td>
    <td><strong>${esc(trade.symbol)}</strong></td><td>${esc(trade.units)}</td><td>${money(trade.localPrice, trade.currency)}</td>
    <td>${money(trade.feeUsd)}</td><td>${money(trade.totalUsd)}</td><td>${esc(time(trade.observedAt))}${trade.marketStatus === 'CLOSED' ? ' · market closed' : ''}</td></tr>`).join('');
  return `<div class="invest-grid">
    <section class="investor-panel">
      <div class="investor-panel-head"><div><span class="investor-kicker">PRACTICE ACCOUNT</span><h2>Your practice portfolio</h2></div>
        <button type="button" class="investor-text-button" data-practice-action="status">Refresh ↻</button></div>
      <dl class="provider-balances">
        <div><dt>Practice cash</dt><dd>${money(account.cashUsd)}</dd></div>
        <div><dt>Total value</dt><dd>${money(account.totalUsd)}</dd></div>
        <div><dt>Since start</dt><dd>${change === null ? '—' : (change >= 0 ? '+' : '') + money(change)}</dd></div>
        <div><dt>Started with</dt><dd>${money(account.startingUsd)}</dd></div>
      </dl>
      <p class="provider-note">${account.totalUsd === null ? 'Some holdings have no recent price, so the total is not shown. ' : ''}Practice fee ${esc((data.limits.feeRate * 100).toFixed(2))}% per trade, like MyStocks' broker fee. Started ${esc(time(account.startedAt))}.</p>
      <button type="button" class="investor-quiet" data-practice-action="reset">Start over with ${money(account.startingUsd)}</button>
    </section>
    <section class="investor-panel">
      <div class="investor-panel-head"><div><span class="investor-kicker">PRACTICE ORDER</span><h2>Buy or sell</h2></div></div>
      <div data-practice-picker></div>
      <form class="provider-form" data-practice-quote>
        <p class="provider-selection" data-practice-selection>Choose a stock above.</p>
        <input name="symbol" type="hidden">
        <label>Side<select name="side"><option value="BUY">Buy</option><option value="SELL">Sell</option></select></label>
        <label>Whole units<input name="units" type="number" min="1" max="1000000" step="1" value="1" required></label>
        <button type="submit" class="investor-primary" disabled>Check price</button>
      </form>
      <div data-practice-ticket></div>
    </section>
    <section class="investor-panel investor-wide">
      <div class="investor-panel-head"><div><span class="investor-kicker">HOLDINGS</span><h2>Practice holdings</h2></div></div>
      ${positionRows ? `<div class="investor-table-wrap"><table class="investor-table"><thead><tr><th>Instrument</th><th>Units</th><th>Cost (USD)</th><th>Price</th><th>Value (USD)</th><th>Price time</th></tr></thead><tbody>${positionRows}</tbody></table></div>` : '<p class="investor-panel-copy">No practice holdings yet. Try buying a few units of a company you know.</p>'}
    </section>
    <section class="investor-panel investor-wide">
      <div class="investor-panel-head"><div><span class="investor-kicker">HISTORY</span><h2>Practice trades</h2></div></div>
      ${tradeRows ? `<div class="investor-table-wrap"><table class="investor-table"><thead><tr><th>When</th><th>Side</th><th>Instrument</th><th>Units</th><th>Price</th><th>Fee</th><th>Total (USD)</th><th>Price observed</th></tr></thead><tbody>${tradeRows}</tbody></table></div>` : '<p class="investor-panel-copy">Your practice trades will appear here.</p>'}
    </section>
  </div>`;
}

export function practiceTicket(q) {
  return `<section class="provider-quote"><h3>${q.side === 'BUY' ? 'Buy' : 'Sell'} ${esc(q.units)} · ${esc(q.symbol)}</h3>
    <dl class="provider-balances">
      <div><dt>Price per unit</dt><dd>${money(q.localPrice, q.currency)}</dd></div>
      <div><dt>Value (USD)</dt><dd>${money(q.gross)}</dd></div>
      <div><dt>Practice fee</dt><dd>${money(q.fee)}</dd></div>
      <div><dt>${q.side === 'BUY' ? 'Total cost' : 'You receive'}</dt><dd>${money(q.total)}</dd></div>
      <div><dt>Price observed</dt><dd>${esc(time(q.observedAt))}${q.marketStatus === 'CLOSED' ? ' · market closed' : ''}</dd></div>
    </dl>
    <p class="provider-note">The order fills at the latest price when you confirm, which can differ from this check.</p>
    <button type="button" class="investor-primary" data-practice-action="trade">Place practice ${q.side === 'BUY' ? 'buy' : 'sell'}</button>
  </section>`;
}

export function mountPracticeWorkspace(host, { signedIn, request, billing }) {
  host.innerHTML = `<section class="investor-page practice-workspace">
    <header class="investor-heading"><div><span class="investor-kicker">LEARN BY DOING</span><h1>Practice</h1>
      <p>Build a portfolio with ${money(10000)} of practice money and real, delayed African market prices.</p></div>
      <button class="investor-quiet" type="button" data-view="learn">Field notes</button></header>
    <p class="provider-status" data-practice-status role="status" aria-live="polite"></p>
    <div data-practice-body>${signedIn ? '<p>Loading your practice account…</p>' : `<section class="investor-panel"><h2>Sign in to practise</h2>
      <p>Your practice portfolio is saved to your Kete account.</p><a class="investor-primary" href="#signin" data-action="account">Sign in</a></section>`}</div>
  </section>`;
  if (!signedIn) return;
  const view = host.querySelector('.practice-workspace');
  const body = view.querySelector('[data-practice-body]');
  const status = view.querySelector('[data-practice-status]');
  let ticket = null;
  let busy = false;
  let billingInfo = null;
  const say = (text, error = false) => { status.textContent = text; status.classList.toggle('negative', error); };

  function render(data) {
    const plus = plusCard(data.limits, billingInfo);
    if (!data.account) {
      body.innerHTML = practiceNotice() + `<section class="investor-panel"><h2>Start practising</h2>
        <p>You get ${money(10000)} of practice money. Buy and sell listed African stocks at MyStocks' delayed prices, with a fee like a real one, and see how your choices perform.</p>
        <button type="button" class="investor-primary" data-practice-action="start">Start my practice account</button></section>` + plus;
      return;
    }
    body.innerHTML = practiceNotice() + practiceMarkup(data) + plus;
    const form = body.querySelector('[data-practice-quote]');
    mountInstrumentPicker(body.querySelector('[data-practice-picker]'), {
      stockOnly: true,
      lookup: params => request({ action: 'catalog', ...params }),
      choose: item => {
        ticket = null;
        body.querySelector('[data-practice-ticket]').replaceChildren();
        form.elements.symbol.value = item.symbol;
        form.querySelector('[data-practice-selection]').textContent = [item.name || item.symbol, item.symbol, item.exchange].filter(Boolean).join(' · ');
        form.querySelector('[type="submit"]').disabled = false;
      }
    });
    form.addEventListener('input', () => { ticket = null; body.querySelector('[data-practice-ticket]').replaceChildren(); });
  }

  async function run(action, fields = {}, button) {
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    say('Working…');
    try {
      if (action === 'quote') {
        ticket = await request({ action, ...fields });
        body.querySelector('[data-practice-ticket]').innerHTML = practiceTicket(ticket);
        return say('Price checked.');
      }
      let done = '';
      if (action === 'trade') {
        if (!ticket) throw new Error('Check the price first.');
        const result = await request({ action, symbol: ticket.symbol, side: ticket.side, units: ticket.units });
        ticket = null;
        done = `Practice ${result.side === 'BUY' ? 'buy' : 'sell'} filled: ${result.units} ${result.symbol} for ${money(result.total)}.`;
      }
      if (action === 'reset') {
        if (!window.confirm('Start over? Your practice holdings are cleared and your cash goes back to the starting amount. Past trades stay in your records.')) return say('');
        await request({ action });
        done = 'Your practice account has started over.';
      }
      if (billing) billingInfo = await billing({ action: 'status' }).catch(() => null);
      render(await request({ action: action === 'start' ? 'start' : 'status' }));
      say(done || (action === 'start' ? 'Your practice account is ready.' : 'Up to date.'));
    } catch (error) {
      if (error.mode === 'off') {
        body.innerHTML = `<section class="investor-panel"><h2>Practice is coming soon</h2><p>Practice trading opens once Kete's market-data approval is in place.</p></section>`;
        return say('');
      }
      say(error.message || 'Practice is temporarily unavailable.', true);
    } finally {
      busy = false;
      if (button?.isConnected) button.disabled = false;
    }
  }

  async function startBilling(kind, button) {
    if (busy || !billing) return;
    busy = true;
    button.disabled = true;
    try {
      const result = await billing({ action: kind });
      if (result.url?.startsWith('https://')) window.location.assign(result.url);
    } catch (error) {
      say(error.message || 'Paystack is unavailable right now.', true);
    } finally {
      busy = false;
      if (button.isConnected) button.disabled = false;
    }
  }

  view.addEventListener('click', event => {
    const action = event.target.closest('[data-practice-action]');
    if (action) return run(action.dataset.practiceAction, {}, action);
    const pay = event.target.closest('[data-practice-billing]');
    if (pay) startBilling(pay.dataset.practiceBilling, pay);
  });
  view.addEventListener('submit', event => {
    if (!event.target.matches('[data-practice-quote]')) return;
    event.preventDefault();
    const form = event.target;
    run('quote', { symbol: form.elements.symbol.value, side: form.elements.side.value, units: Number(form.elements.units.value) }, event.submitter);
  });

  // Returning from Paystack checkout: confirm the payment on the server, then show the result.
  const reference = new URLSearchParams(window.location.search).get('reference');
  if (reference && billing) {
    history.replaceState(null, '', window.location.pathname + '#practice');
    billing({ action: 'verify', reference })
      .then(result => say(result.confirmed ? 'Payment confirmed. Kete Plus is active.' : 'Paystack has not confirmed the payment yet. It can take a minute.'))
      .catch(error => say(error.message, true))
      .finally(() => run('status'));
  } else {
    run('status');
  }
}
