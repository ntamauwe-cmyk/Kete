import { buildPaperOrder, paperCanCancel, paperOrderReference } from './alpaca-order-details.js';
import './alpaca-orders.css';
import { alpacaDecline, coachingEnabled, sellPrompt, sellPromptMarkup, setCoaching } from './sell-coaching.js';

const pendingKey = 'kete.alpaca.pending-reference';
const orderTypes = {
  market: 'Market', limit: 'Limit', stop: 'Stop loss', oco: 'Stop loss and take profit'
};
const tifNames = { day: 'Day', gtc: 'Good till canceled' };
const entity = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '—').replace(/[&<>"']/g, char => entity[char]);
const capitalized = value => typeof value === 'string' && value ? value[0].toUpperCase() + value.slice(1).replace(/_/g, ' ') : '—';
const time = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : '—';

function money(value, currency = 'USD', price = false) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: /^[A-Z]{3}$/.test(currency ?? '') ? currency : 'USD',
    maximumFractionDigits: price && Math.abs(Number(value)) < 1 ? 4 : 2 }).format(Number(value));
}

function table(headers, rows, empty, name, actions) {
  if (!rows.length) return `<p>${empty}</p>`;
  return `<div class="investor-table-wrap" role="region" aria-label="${name}" tabindex="0">
    <table class="investor-table alpaca-table"><thead><tr>${headers.map(label => `<th scope="col">${label}</th>`).join('')}${actions ? '<th scope="col">Actions</th>' : ''}</tr></thead>
    <tbody>${rows.map((row, index) => `<tr>${row.map(value => `<td>${esc(value)}</td>`).join('')}${actions ? `<td>${actions(index)}</td>` : ''}</tr>`).join('')}</tbody></table>
  </div>`;
}

function accountMarkup({ account, checkedAt }) {
  return `<dl class="provider-balances alpaca-balances">
    <div><dt>Virtual cash</dt><dd>${money(account.cash, account.currency)}</dd></div>
    <div><dt>Buying power</dt><dd>${money(account.buyingPower, account.currency)}</dd></div>
    <div><dt>Account equity</dt><dd>${money(account.equity, account.currency)}</dd></div>
  </dl>
  <p>Paper account status · ${esc(capitalized(account.status?.toLowerCase()))}${account.tradingBlocked ? ' · Trading blocked' : ''}</p>
  <p class="provider-note">Checked ${esc(time(checkedAt))}</p>`;
}

function ordersMarkup(orders) {
  const orderRows = (row, leg = false) => [
    row.symbol, leg ? `Exit · ${capitalized(row.type)}` : row.orderClass === 'oco' ? 'Paired sell exits' : capitalized(row.type),
    capitalized(row.side), row.quantity, row.filled, capitalized(row.status),
    row.stopPrice ? money(row.stopPrice, 'USD', true) + ' stop' : money(row.limitPrice, 'USD', true),
    money(row.fillPrice, 'USD', true), time(row.submittedAt), row.id
  ];
  const entries = orders.flatMap(order => [{ row: orderRows(order), order }, ...order.legs.map(leg => ({ row: orderRows(leg, true) }))]);
  return table(['Ticker', 'Order', 'Side', 'Shares', 'Filled', 'Status', 'Order price', 'Avg fill', 'Submitted', 'Alpaca ID'],
    entries.map(entry => entry.row), 'Paper orders appear here after submission.', 'Alpaca paper orders', index => {
      const order = entries[index].order;
      return order && paperOrderReference.test(order.reference) && paperCanCancel(order.status)
        ? `<button class="investor-quiet" type="button" data-alpaca-cancel="${esc(order.reference)}">Cancel paper order</button>`
        : '—';
    });
}

function positionsMarkup(positions) {
  return table(['Ticker', 'Side', 'Shares', 'Available', 'Last broker price', 'Value', 'Unrealized gain/loss'], positions.map(row => [
    row.symbol, capitalized(row.side), row.quantity, row.available, money(row.price, 'USD', true), money(row.value), money(row.gain)
  ]), 'The paper account has no open US equity positions.', 'Alpaca paper positions');
}

function reviewMarkup(order, type) {
  const limit = order.limit_price;
  const stop = order.stop_price ?? order.stop_loss?.stop_price;
  const profit = order.take_profit?.limit_price;
  const parts = [orderTypes[type], tifNames[order.time_in_force]];
  if (limit) parts.push('Limit ' + money(limit, 'USD', true));
  if (stop) parts.push('Stop trigger ' + money(stop, 'USD', true));
  if (profit) parts.push('Take-profit limit ' + money(profit, 'USD', true));
  const notes = [];
  if (order.type === 'market') notes.push('The simulated fill price can differ from the last displayed trade.');
  if (stop) notes.push('A triggered stop becomes a market order, so its fill can differ from the trigger price.');
  if (['bracket', 'oto'].includes(order.order_class)) notes.push('Exit orders activate after the buy fills in full.');
  if (['bracket', 'oco'].includes(order.order_class)) notes.push('When one exit fills, Alpaca requests cancellation of the other.');
  return `<section class="provider-quote" aria-label="Review paper order">
    <h3>${esc(capitalized(order.side))} ${esc(order.qty)} ${esc(order.symbol)}</h3>
    <p>${esc(parts.join(' · '))}</p>
    ${notes.length ? `<p class="provider-note">${esc(notes.join(' '))}</p>` : ''}
    ${order.side === 'sell' ? '<div data-alpaca-coaching></div>' : ''}
    <div class="provider-actions alpaca-review-actions">
      <button type="button" class="investor-primary" data-alpaca-confirm>Submit paper order</button>
      <button type="button" class="investor-quiet" data-alpaca-edit>Edit order</button>
    </div>
  </section>`;
}

function storedReference() {
  try {
    const value = sessionStorage.getItem(pendingKey);
    return value && paperOrderReference.test(value) ? value : '';
  } catch { return ''; }
}

function persistReference(reference) {
  try {
    if (reference) sessionStorage.setItem(pendingKey, reference);
    else sessionStorage.removeItem(pendingKey);
  } catch { /* Keep the pending reference in the mounted ticket when storage is disabled. */ }
}

const definiteErrors = new Set([
  'ASSET_UNAVAILABLE', 'INSUFFICIENT_SHARES', 'INVALID_ORDER', 'METHOD_NOT_ALLOWED', 'ORDER_REJECTED',
  'PAPER_ACCESS_ERROR', 'PAPER_OWNER_REQUIRED', 'PAPER_RATE_LIMIT', 'PAPER_READ_FAILED', 'PAPER_UNAVAILABLE', 'SHORT_POSITION_OPEN'
]);

export function mountAlpacaOrders(host, { request }) {
  host.innerHTML = `<div class="provider-broker-grid alpaca-order-grid">
    <section class="investor-panel provider-section" aria-labelledby="alpaca-ticket-heading">
      <h2 id="alpaca-ticket-heading">Place a paper order</h2>
      <p>Trade US stocks and ETFs with virtual funds during regular market hours.</p>
      <form class="provider-form alpaca-order-form" data-alpaca-ticket>
        <fieldset disabled>
          <legend class="alpaca-hidden">Paper order details</legend>
          <label>Ticker<input name="symbol" type="text" maxlength="15" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="AAPL" required></label>
          <label>Side<select name="side"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
          <label>Order type<select name="type"></select></label>
          <label>Whole shares<input name="qty" type="number" min="1" step="1" value="1" required></label>
          <label>Duration<select name="timeInForce"><option value="day">Day</option><option value="gtc">Good till canceled</option></select></label>
          <label data-alpaca-limit hidden>Limit price (USD)<input name="limitPrice" type="text" inputmode="decimal"></label>
          <label data-alpaca-stop>Stop-loss trigger (USD) <input name="stopLoss" type="text" inputmode="decimal"></label>
          <label data-alpaca-profit>Take-profit price (USD) <input name="takeProfit" type="text" inputmode="decimal"></label>
          <p class="provider-note alpaca-full-width" data-alpaca-exits></p>
          <p class="provider-note alpaca-full-width" data-alpaca-quote hidden></p>
          <button type="submit" class="investor-primary">Review paper order</button>
        </fieldset>
      </form>
      <div data-alpaca-review></div>
      <div data-alpaca-receipt></div>
      <p class="provider-status alpaca-trade-status" data-alpaca-trade-status role="status" aria-live="polite"></p>
    </section>
    <section class="investor-panel provider-section" aria-labelledby="alpaca-balance-heading">
      <h2 id="alpaca-balance-heading">Virtual account</h2>
      <div data-alpaca-account></div>
      <div class="provider-actions"><button type="button" class="investor-quiet" data-alpaca-refresh>Refresh Alpaca account</button></div>
      <p class="provider-status alpaca-trade-status" data-alpaca-account-status role="status" aria-live="polite"></p>
    </section>
  </div>
  <section class="investor-panel provider-section" aria-labelledby="alpaca-order-history-heading">
    <h2 id="alpaca-order-history-heading">Recent paper orders</h2>
    <div data-alpaca-history></div>
  </section>
  <section class="investor-panel provider-section" aria-labelledby="alpaca-positions-heading">
    <h2 id="alpaca-positions-heading">Paper positions</h2>
    <div data-alpaca-positions></div>
  </section>`;

  const find = selector => host.querySelector(selector);
  const form = find('[data-alpaca-ticket]');
  const fields = form.elements;
  const fieldset = form.querySelector('fieldset');
  const reviewArea = find('[data-alpaca-review]');
  const receipt = find('[data-alpaca-receipt]');
  const tradeStatus = find('[data-alpaca-trade-status]');
  const accountStatus = find('[data-alpaca-account-status]');
  const refreshButton = find('[data-alpaca-refresh]');
  let available = false;
  let writing = false;
  let pending = storedReference();
  let review = null;
  let selected = null;
  let positions = [];
  let positionsAt = null;

  function coachingStorage() {
    try { return window.localStorage; } catch { return null; }
  }

  // Neutral questions shown alongside a sell review after a broker-reported decline. They never gate the order.
  function showCoaching() {
    const target = reviewArea.querySelector('[data-alpaca-coaching]');
    if (!target || !review) return;
    const position = positions.find(row => row.symbol === String(review.symbol).trim().toUpperCase());
    const prompt = sellPrompt(alpacaDecline(position, positionsAt));
    const enabled = coachingEnabled(coachingStorage());
    target.innerHTML = prompt || !enabled ? sellPromptMarkup(prompt, { enabled, escape: esc }) : '';
  }

  function message(target, value, error = false) {
    target.textContent = value;
    target.classList.toggle('negative', error);
  }

  function updateEnabled() {
    fieldset.disabled = !available || writing || Boolean(pending);
  }

  function showQuote() {
    const quote = find('[data-alpaca-quote]');
    const match = selected?.symbol === fields.symbol.value.trim().toUpperCase();
    const price = selected?.price;
    const asOf = time(selected?.asOf);
    quote.hidden = !match || !Number.isFinite(price) || asOf === '—';
    quote.textContent = quote.hidden ? '' : `${selected.name || selected.symbol} · IEX reference ${money(price, 'USD', true)} · ${asOf}`;
  }

  function showFields(resetTypes = false) {
    const buying = fields.side.value === 'buy';
    if (resetTypes) {
      const current = fields.type.value;
      const types = buying ? ['market', 'limit'] : ['market', 'limit', 'stop', 'oco'];
      fields.type.replaceChildren(...types.map(type => new Option(orderTypes[type], type)));
      if (types.includes(current)) fields.type.value = current;
    }
    const type = fields.type.value;
    const showPrice = (selector, enabled, required) => {
      const label = find(selector);
      const input = label.querySelector('input');
      label.hidden = !enabled;
      input.disabled = !enabled;
      input.required = required;
    };
    showPrice('[data-alpaca-limit]', type === 'limit', type === 'limit');
    showPrice('[data-alpaca-stop]', buying || ['stop', 'oco'].includes(type), ['stop', 'oco'].includes(type));
    showPrice('[data-alpaca-profit]', buying || type === 'oco', type === 'oco');
    const note = find('[data-alpaca-exits]');
    note.hidden = !buying;
    note.textContent = buying ? 'Optional exit prices. Leave either field blank to omit that exit.' : '';
  }

  function clearReview() {
    review = null;
    reviewArea.replaceChildren();
  }

  function showReceipt(order) {
    receipt.innerHTML = `<div class="provider-quote alpaca-receipt">
      <h3>${esc(order.symbol)} paper order · ${esc(capitalized(order.status))}</h3>
      <p>Alpaca ID <span class="alpaca-reference">${esc(order.id)}</span></p>
      <p>Kete reference <span class="alpaca-reference">${esc(order.reference)}</span></p>
      <button type="button" class="investor-quiet" data-alpaca-lookup="${esc(order.reference)}">Check order status</button>
    </div>`;
  }

  function showPending() {
    receipt.innerHTML = `<div class="provider-quote alpaca-receipt">
      <h3>Paper order awaiting confirmation</h3>
      <p>Kete reference <span class="alpaca-reference">${esc(pending)}</span></p>
      <p>Check this reference or the <a href="https://app.alpaca.markets/paper/dashboard" target="_blank" rel="noopener noreferrer">Alpaca paper dashboard</a> before placing another order.</p>
      <div class="provider-actions">
        <button type="button" class="investor-quiet" data-alpaca-lookup="${esc(pending)}">Check order status</button>
        <button type="button" class="investor-quiet" data-alpaca-clear>Alpaca confirmed no order</button>
      </div>
    </div>`;
  }

  function markPending(reference) {
    pending = reference;
    persistReference(reference);
    updateEnabled();
  }

  async function refresh() {
    if (refreshButton.disabled) return;
    refreshButton.disabled = true;
    message(accountStatus, 'Loading Alpaca paper account…');
    try {
      const data = await request();
      find('[data-alpaca-account]').innerHTML = accountMarkup(data);
      find('[data-alpaca-history]').innerHTML = ordersMarkup(data.orders);
      find('[data-alpaca-positions]').innerHTML = positionsMarkup(data.positions);
      positions = Array.isArray(data.positions) ? data.positions : [];
      positionsAt = new Date();
      available = data.account.status === 'ACTIVE' && !data.account.tradingBlocked;
      message(accountStatus, available ? '' : 'Alpaca has restricted paper order submission for this account.');
    } catch (error) {
      available = false;
      clearReview();
      message(accountStatus, error.message, true);
    } finally {
      refreshButton.disabled = false;
      updateEnabled();
    }
  }

  async function checkOrder(reference, button) {
    if (!paperOrderReference.test(reference) || button.disabled) return;
    button.disabled = true;
    const clearButton = find('[data-alpaca-clear]');
    if (clearButton) clearButton.disabled = true;
    message(tradeStatus, 'Checking order status…');
    try {
      const { order } = await request({ reference });
      if (pending === reference) markPending('');
      showReceipt(order);
      message(tradeStatus, 'Paper order status updated.');
      void refresh();
    } catch (error) {
      message(tradeStatus, error.message, true);
    } finally {
      button.disabled = false;
      if (clearButton) clearButton.disabled = false;
    }
  }

  async function submitOrder() {
    if (!available || writing || pending || !review) return;
    const details = review;
    writing = true;
    markPending(details.reference);
    clearReview();
    message(tradeStatus, 'Submitting paper order to Alpaca…');
    try {
      const { order } = await request({ action: 'submit', ...details });
      if (order?.reference !== details.reference || !order.status) throw new Error('Alpaca has yet to confirm the paper order.');
      markPending('');
      showReceipt(order);
      message(tradeStatus, 'Paper order recorded by Alpaca.');
      void refresh();
    } catch (error) {
      if (definiteErrors.has(error.code)) {
        markPending('');
        receipt.replaceChildren();
      } else {
        showPending();
      }
      message(tradeStatus, error.message, true);
    } finally {
      writing = false;
      updateEnabled();
      find('[data-alpaca-lookup]')?.focus();
      if (!receipt.childElementCount) fields.symbol.focus();
    }
  }

  async function cancelOrder(button) {
    if (button.disabled || writing) return;
    button.disabled = true;
    writing = true;
    updateEnabled();
    message(tradeStatus, 'Checking cancellation with Alpaca…');
    try {
      const { order, cancellationRequested } = await request({ action: 'cancel', reference: button.dataset.alpacaCancel });
      showReceipt(order);
      message(tradeStatus, order.status === 'canceled' ? 'Alpaca confirmed the paper order was canceled.'
        : cancellationRequested ? 'Cancellation requested. Check the broker status for confirmation.'
        : 'Alpaca reported the latest paper order status.');
      void refresh();
    } catch (error) {
      message(tradeStatus, error.message, true);
    } finally {
      writing = false;
      button.disabled = false;
      updateEnabled();
    }
  }

  form.addEventListener('input', event => {
    clearReview();
    if (event.target === fields.side) showFields(true);
    if (event.target === fields.type) showFields();
    if (event.target === fields.symbol) showQuote();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (fieldset.disabled) return;
    clearReview();
    const details = { ...Object.fromEntries(new FormData(form)), reference: 'kete-' + crypto.randomUUID() };
    try {
      const order = buildPaperOrder(details);
      review = details;
      reviewArea.innerHTML = reviewMarkup(order, details.type);
      showCoaching();
      reviewArea.querySelector('[data-alpaca-confirm]').focus();
      message(tradeStatus, '');
    } catch (error) {
      message(tradeStatus, error.message, true);
    }
  });

  host.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-alpaca-refresh]')) void refresh();
    if (button.matches('[data-alpaca-confirm]')) void submitOrder();
    if (button.matches('[data-coaching-toggle]')) {
      setCoaching(coachingStorage(), button.dataset.coachingToggle === 'on');
      showCoaching();
      reviewArea.querySelector('[data-alpaca-confirm]')?.focus();
    }
    if (button.matches('[data-alpaca-lookup]')) void checkOrder(button.dataset.alpacaLookup, button);
    if (button.matches('[data-alpaca-cancel]')) void cancelOrder(button);
    if (button.matches('[data-alpaca-edit]')) {
      clearReview();
      fields.symbol.focus();
    }
    if (button.matches('[data-alpaca-clear]')) {
      markPending('');
      receipt.replaceChildren();
      fields.symbol.focus();
      message(tradeStatus, 'Paper order ticket unlocked.');
    }
  });

  showFields(true);
  if (pending) showPending();
  void refresh();

  return {
    select(item) {
      selected = item;
      fields.symbol.value = item.symbol;
      clearReview();
      showQuote();
      if (fieldset.disabled) host.scrollIntoView({ block: 'start' });
      else fields.symbol.focus();
    }
  };
}
