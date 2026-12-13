// Invest: the investor's own MyStocks account through Kete. Every figure shown comes from MyStocks with its time;
// Kete adds nothing to a balance, price or order status.
import { mountInstrumentPicker } from './instrument-picker.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (value, currency = 'USD') => value == null || !Number.isFinite(Number(value)) ? '—' : new Intl.NumberFormat('en', {
  style: 'currency', currency: /^[A-Z]{3}$/.test(currency ?? '') ? currency : 'USD'
}).format(Number(value));
const time = value => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString() : '—';
const cancellable = order => ['PENDING', 'WORKING'].includes(order.execution);
const statusText = { PENDING: 'Waiting', WORKING: 'Waiting for price', PARTIALLY_FILLED: 'Partly filled', FILLED: 'Filled',
  REJECTED: 'Rejected', CANCELLED: 'Cancelled', EXPIRED: 'Expired' };

export function serviceNotice(service) {
  if (!service || service.state === 'operational') return '';
  return `<p class="provider-service-notice provider-service-${esc(service.state)}" role="status">${esc(service.message)}</p>`;
}

export function modeNotice(mode) {
  return mode === 'sandbox' ? `<p class="invest-mode" role="note"><strong>Test environment.</strong> This MyStocks sandbox uses virtual money.
    No real shares or funds move.</p>` : '';
}

export function identityMarkup() {
  return `<p>MyStocks needs your identity verified before you can trade. The check takes about 3 minutes with Dojah, our identity partner:
    your BVN or NIN, then a quick selfie. It opens in a new tab on Dojah's site; Kete keeps only the result.</p>
    <button type="button" class="investor-primary" data-invest-action="identity">Verify my identity</button>
    <button type="button" class="investor-quiet" data-invest-action="verify-identity" data-identity-recheck hidden>Check my result</button>`;
}

export function accountMarkup(data) {
  const { account, balances, holdings = [], orders = [] } = data;
  const verified = String(account.kyc ?? '').toUpperCase() === 'VERIFIED';
  const sandbox = data.mode === 'sandbox';
  const holdingRows = holdings.map(row => `<tr><td><strong>${esc(row.symbol)}</strong><small>${esc(row.name || '')}</small></td>
    <td>${esc(row.units ?? '—')}</td><td>${row.valued ? money(row.localPrice, row.currency) : '—'}</td>
    <td>${row.valued ? money(row.valueUsd) : '—'}</td><td>${esc(time(row.asOf))}${row.stale ? ' · Stale' : ''}</td></tr>`).join('');
  const orderRows = orders.map(order => `<tr><td>${esc(time(order.placedAt))}</td><td>${esc(order.side === 'SELL' ? 'Sell' : 'Buy')}</td>
    <td><strong>${esc(order.symbol)}</strong></td><td>${esc(order.units ?? '—')}</td><td>${esc(order.filled ?? '—')}</td>
    <td>${esc(statusText[order.execution] || order.execution || 'Unknown')}</td><td>${money(order.total)}</td>
    <td>${cancellable(order) ? `<button type="button" class="investor-quiet" data-invest-cancel="${esc(order.id)}">Cancel</button>` : ''}</td></tr>`).join('');
  return `<div class="invest-grid">
    <section class="investor-panel">
      <div class="investor-panel-head"><div><span class="investor-kicker">MYSTOCKS ACCOUNT</span><h2>Your account</h2></div>
        <button type="button" class="investor-text-button" data-invest-action="status">Refresh ↻</button></div>
      <dl class="provider-balances">
        <div><dt>${sandbox ? 'Virtual cash' : 'Cash'}</dt><dd>${money(balances?.cash)}</dd></div>
        <div><dt>Buying power</dt><dd>${money(balances?.buyingPower)}</dd></div>
        <div><dt>Unsettled proceeds</dt><dd>${money(balances?.unsettled)}</dd></div>
        <div><dt>Locked in waiting orders</dt><dd>${money(balances?.pendingBuyEscrow)}</dd></div>
      </dl>
      <p class="provider-note">Account ${esc(account.status || 'status unknown')} · Identity ${verified ? 'verified' : 'not yet verified'} · As reported by MyStocks ${esc(time(data.checkedAt))}</p>
      ${sandbox ? '<button type="button" class="investor-quiet" data-invest-action="credit">Add $1,000 virtual funds</button><p class="provider-note">One virtual credit per day.</p>' : ''}
    </section>
    <section class="investor-panel">
      <div class="investor-panel-head"><div><span class="investor-kicker">ORDER</span><h2>Buy or sell</h2></div></div>
      ${verified ? `<div data-invest-picker></div>
        <form class="provider-form" data-invest-quote>
          <p class="provider-selection" data-invest-selection>Choose a stock above.</p>
          <input name="symbol" type="hidden">
          <label>Side<select name="side"><option value="BUY">Buy</option><option value="SELL">Sell</option></select></label>
          <label>Whole units<input name="units" type="number" min="1" max="1000000" step="1" value="1" required></label>
          <button type="submit" class="investor-primary" disabled>Get price and fee</button>
        </form>
        <div data-invest-ticket></div>` : identityMarkup()}
    </section>
    <section class="investor-panel investor-wide">
      <div class="investor-panel-head"><div><span class="investor-kicker">HOLDINGS</span><h2>Held at MyStocks</h2></div></div>
      ${holdingRows ? `<div class="investor-table-wrap"><table class="investor-table"><thead><tr><th>Instrument</th><th>Units</th><th>Price</th><th>Value (USD)</th><th>Price time</th></tr></thead><tbody>${holdingRows}</tbody></table></div>` : '<p class="investor-panel-copy">No holdings yet.</p>'}
    </section>
    <section class="investor-panel investor-wide">
      <div class="investor-panel-head"><div><span class="investor-kicker">ORDERS</span><h2>Recent orders</h2></div></div>
      ${orderRows ? `<div class="investor-table-wrap"><table class="investor-table"><thead><tr><th>Placed</th><th>Side</th><th>Instrument</th><th>Units</th><th>Filled</th><th>Status</th><th>Total (USD)</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${orderRows}</tbody></table></div>` : '<p class="investor-panel-copy">No orders yet.</p>'}
    </section>
  </div>`;
}

export function ticketMarkup(q) {
  const amount = q.side === 'BUY' ? 'Total cost' : 'Estimated proceeds';
  const refusal = q.side === 'BUY' ? 'MyStocks reports that your buying power does not cover this order.'
    : 'MyStocks did not confirm enough units to sell.';
  return `<section class="provider-quote"><h3>${q.side === 'BUY' ? 'Buy' : 'Sell'} ${esc(q.units)} · ${esc(q.symbol)}</h3>
    <dl class="provider-balances">
      <div><dt>Price per unit</dt><dd>${money(q.unitPrice, q.currency)}</dd></div>
      <div><dt>MyStocks fee</dt><dd>${money(q.feeUsd)}</dd></div>
      <div><dt>${amount}</dt><dd>${money(q.amountUsd)}</dd></div>
      <div><dt>Price observed</dt><dd>${esc(time(q.asOf))}${q.stale ? ' · Stale' : ''}</dd></div>
    </dl>
    ${q.confirmation ? `<p class="provider-note">This price is held until ${esc(new Date(q.expiresAt).toLocaleTimeString())}. MyStocks executes the order; the final price may differ for a market order.</p>
      <button type="button" class="investor-primary" data-invest-action="submit">Confirm ${q.side === 'BUY' ? 'buy' : 'sell'} order</button>` : `<p class="negative">${refusal}</p>`}
  </section>`;
}

export function mountInvestWorkspace(host, { signedIn, request }) {
  host.innerHTML = `<section class="investor-page invest-workspace">
    <header class="investor-heading"><div><span class="investor-kicker">INVEST THROUGH KETE</span><h1>Invest</h1>
      <p>Your own account at MyStocks, the licensed broker that holds your investments and executes your orders.</p></div>
      <button class="investor-quiet" type="button" data-view="portfolio">Portfolio records</button></header>
    <p class="provider-status" data-invest-status role="status" aria-live="polite"></p>
    <div data-invest-pending hidden class="investor-panel"><p data-invest-pending-text></p>
      <button type="button" class="investor-quiet" data-invest-action="lookup">Check order status</button></div>
    <div data-invest-body>${signedIn ? '<p>Loading your MyStocks account…</p>' : `<section class="investor-panel"><h2>Sign in to invest</h2>
      <p>Investing through Kete uses your own MyStocks account.</p><a class="investor-primary" href="#signin" data-action="account">Sign in</a></section>`}</div>
  </section>`;
  if (!signedIn) return;
  const view = host.querySelector('.invest-workspace');
  const body = view.querySelector('[data-invest-body]');
  const status = view.querySelector('[data-invest-status]');
  const pendingBox = view.querySelector('[data-invest-pending]');
  let quote = null;
  let pending = null;
  let busy = false;
  let formVersion = 0;

  const say = (text, error = false) => { status.textContent = text; status.classList.toggle('negative', error); };
  const setPending = value => {
    pending = value;
    pendingBox.hidden = !value;
    view.querySelector('[data-invest-pending-text]').textContent = value
      ? `MyStocks did not confirm your ${value.symbol} order yet. Check its status before ordering again.` : '';
  };

  function render(data) {
    if (!data.account) {
      body.innerHTML = serviceNotice(data.service) + modeNotice(data.mode) + `<section class="investor-panel"><h2>Open your investment account</h2>
        <p>Kete opens an account for you at MyStocks with your email address. MyStocks holds your money and investments; Kete never does.
        You can trade once your identity is verified.</p>
        <button type="button" class="investor-primary" data-invest-action="open">Open my MyStocks account</button></section>`;
      return;
    }
    body.innerHTML = serviceNotice(data.service) + modeNotice(data.mode) + accountMarkup(data);
    const picker = body.querySelector('[data-invest-picker]');
    if (!picker) return;
    const form = body.querySelector('[data-invest-quote]');
    mountInstrumentPicker(picker, {
      stockOnly: true,
      lookup: params => request({ action: 'catalog', ...params }),
      choose: item => {
        formVersion++;
        quote = null;
        body.querySelector('[data-invest-ticket]').replaceChildren();
        form.elements.symbol.value = item.symbol;
        form.querySelector('[data-invest-selection]').textContent = [item.name || item.symbol, item.symbol, item.exchange].filter(Boolean).join(' · ');
        form.querySelector('[type="submit"]').disabled = false;
      }
    });
    form.addEventListener('input', () => { formVersion++; quote = null; body.querySelector('[data-invest-ticket]').replaceChildren(); });
  }

  async function run(action, fields = {}, button) {
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    say('Contacting MyStocks…');
    let order = null;
    try {
      if (action === 'quote') {
        const version = formVersion;
        const next = await request({ action, ...fields });
        if (version !== formVersion) return say('The order changed. Get a new price.');
        quote = next;
        const ticket = body.querySelector('[data-invest-ticket]');
        ticket.innerHTML = ticketMarkup(next);
        if (next.confirmation) setTimeout(() => {
          if (quote !== next || !ticket.isConnected) return;
          quote = null;
          ticket.querySelector('[data-invest-action="submit"]')?.remove();
          say('The price expired. Get a new price to continue.');
        }, Math.max(0, next.expiresAt - Date.now()));
        return say('Price received from MyStocks.');
      }
      if (action === 'submit') {
        if (!quote?.confirmation) throw new Error('Get a fresh price to continue.');
        const { confirmation, symbol, reference } = quote;
        quote = null;
        try { order = (await request({ action, confirmation })).order; }
        catch (error) {
          if (!error.status || error.status >= 500 || error.code === 'ORDER_UNCONFIRMED') setPending({ symbol, reference });
          throw error;
        }
      }
      if (action === 'lookup') {
        order = (await request({ action: 'order', ...pending })).order;
        if (!order) return say('MyStocks has not reported this order yet. Check again shortly.');
        setPending(null);
      }
      if (action === 'identity') {
        const settings = await request({ action });
        if (settings.state === 'verified') { render(await request({ action: 'status' })); return say(settings.message); }
        if (!settings.url?.startsWith('https://identity.dojah.io')) throw new Error('The identity check could not start.');
        sessionStorage.setItem('kete-identity-reference', settings.reference);
        window.open(settings.url, '_blank', 'noopener');
        const recheck = body.querySelector('[data-identity-recheck]');
        if (recheck) recheck.hidden = false;
        return say('Complete the check in the Dojah tab, then come back and choose "Check my result".');
      }
      if (action === 'verify-identity') {
        const reference = sessionStorage.getItem('kete-identity-reference');
        if (!reference) throw new Error('Start the identity check first.');
        say('Checking your result with Dojah…');
        const result = await request({ action, reference });
        if (result.state !== 'verified') return say(result.message, result.state === 'failed' || result.state === 'review');
        sessionStorage.removeItem('kete-identity-reference');
        render(await request({ action: 'status' }));
        return say(result.message);
      }
      if (action === 'cancel') order = (await request({ action, orderId: fields.orderId })).order;
      if (action === 'credit') await request({ action });
      render(await request({ action: action === 'open' ? 'open' : 'status' }));
      say(order ? `Order ${order.id}: ${statusText[order.execution] || order.execution || 'received'}.` :
        action === 'open' ? 'Your MyStocks account is open.' : action === 'credit' ? 'Virtual funds added.' : 'Up to date.');
    } catch (error) {
      if (error.mode === 'off') {
        body.innerHTML = `<section class="investor-panel"><h2>Investing through Kete is not open yet</h2>
          <p>You can keep recording trades from your broker in Portfolio. We will let you know when investing opens.</p></section>`;
        return say('');
      }
      say(error.message || 'MyStocks could not complete this request.', true);
    } finally {
      busy = false;
      if (button?.isConnected) button.disabled = false;
    }
  }

  view.addEventListener('click', event => {
    const action = event.target.closest('[data-invest-action]');
    if (action) return run(action.dataset.investAction, {}, action);
    const cancel = event.target.closest('[data-invest-cancel]');
    if (cancel && window.confirm('Ask MyStocks to cancel this order? An order that has already filled cannot be cancelled.')) {
      run('cancel', { orderId: cancel.dataset.investCancel }, cancel);
    }
  });
  view.addEventListener('submit', event => {
    if (!event.target.matches('[data-invest-quote]')) return;
    event.preventDefault();
    const form = event.target;
    run('quote', { symbol: form.elements.symbol.value, side: form.elements.side.value, units: Number(form.elements.units.value) }, event.submitter);
  });
  run('status');
}
