import { indexMarketQuotes, quoteForListing, quoteValues } from './market-quotes.js';
import { watchlistCalendar } from './market-calendar.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const shortMoney = (value, currency) => new Intl.NumberFormat(undefined, {
  style: 'currency', currency, maximumFractionDigits: 6
}).format(value);

export function evaluatePriceTargets(targets, providerQuotes, now = Date.now()) {
  const quotes = indexMarketQuotes(providerQuotes);
  const results = new Map();
  for (const target of targets) {
    if (!target.active) continue;
    const quote = quoteForListing(quotes, target);
    const { price } = quoteValues(quote);
    const observed = Date.parse(quote?.asOf ?? quote?.dataQuality?.asOf ?? quote?.lastPriceUpdate ?? quote?.timestamp);
    if (price === null || quote.stale || quote.dataQuality?.stale || !Number.isFinite(observed) ||
        observed > now + 60000 || observed < now - 30 * 60000) continue;
    const reached = target.direction === 'at_or_above' ? price >= Number(target.target_price) : price <= Number(target.target_price);
    results.set(target.id, { price, reached, observed });
  }
  return results;
}

export function mountPriceAlertWorkspace(host, { load, create, toggle, remove, readQuotes, readCalendar }) {
  host.innerHTML = `<section class="investor-page">
    <header class="investor-heading"><div><h1>Price targets</h1>
      <p>Set a price for an investment in your watchlist. Check your targets against available MyStocks Africa quotes.</p></div>
      <button class="investor-quiet" data-view="watchlist">Watchlists</button></header>
    <p data-price-alert-status role="status" aria-live="polite">Loading your price targets…</p>
    <div class="watchlist-layout">
      <section class="investor-panel"><h2>New price target</h2><div data-price-form></div></section>
      <section class="investor-panel"><h2>Saved targets</h2>
        <p>Quotes are delayed. This workspace checks targets when you select Check prices.</p>
        <button class="investor-quiet" type="button" data-price-check>Check prices</button>
        <div data-price-targets></div>
      </section>
    </div>
    ${readCalendar ? `<section class="investor-panel">
      <div class="investor-panel-head"><div><h2>Watchlist calendar</h2>
        <p>MyStocks Africa announcements and contractual maturity dates for your saved investments.</p></div>
        <button class="investor-quiet" type="button" data-calendar-check>Refresh calendar</button></div>
      <div data-calendar-results aria-live="polite"></div>
    </section>` : ''}
  </section>`;
  const page = host.firstElementChild;
  const status = page.querySelector('[data-price-alert-status]');
  const formHost = page.querySelector('[data-price-form]');
  const list = page.querySelector('[data-price-targets]');
  const checkButton = page.querySelector('[data-price-check]');
  const calendarButton = page.querySelector('[data-calendar-check]');
  const calendar = page.querySelector('[data-calendar-results]');
  let targets = [];
  let listings = [];
  let results = new Map();
  let busy = false;

  function renderTargets() {
    checkButton.disabled = !targets.some(target => target.active);
    list.innerHTML = targets.length ? targets.map(target => {
      const result = results.get(target.id);
      const condition = target.direction === 'at_or_above' ? 'At or above' : 'At or below';
      const detail = result ? (result.reached ? 'Target reached' : 'Target open') + ' · '
        + shortMoney(result.price, target.currency) + ' · ' + new Date(result.observed).toLocaleString()
        : target.active ? 'Awaiting a recent quote' : 'Paused';
      return `<article class="watchlist-row">
        <p><strong>${esc(target.symbol)}</strong> · ${esc(target.exchange)}<br>
          ${condition} ${esc(shortMoney(target.target_price, target.currency))}</p>
        <p>${esc(detail)}</p>
        <div class="watchlist-actions">
          <button class="investor-quiet" type="button" data-price-toggle="${esc(target.id)}">${target.active ? 'Pause' : 'Resume'}</button>
          <button class="investor-quiet" type="button" data-price-remove="${esc(target.id)}">Remove target</button>
        </div>
      </article>`;
    }).join('') : '<p>Saved price targets appear here.</p>';
  }

  async function refresh() {
    ({ targets, listings } = await load());
    formHost.innerHTML = listings.length ? `<form class="planning-form">
      <label>Investment<select name="listing" required>${listings.map(item =>
        `<option value="${esc(item.instrument_id)}">${esc(item.instrument_name || item.instrument_symbol)} · ${esc(item.instrument_symbol)} · ${esc(item.instrument_currency)}</option>`).join('')}</select></label>
      <label>Condition<select name="direction"><option value="at_or_above">At or above</option><option value="at_or_below">At or below</option></select></label>
      <label>Target price per unit<input type="number" name="target" inputmode="decimal" min="0.000001" max="1000000000" step="0.000001" required></label>
      <button class="investor-primary" type="submit">Save price target</button>
    </form>` : '<p>Save a listing with a trading currency from Explore to set a target.</p><button class="investor-quiet" data-view="explore">Explore investments</button>';
    renderTargets();
  }

  async function refreshCalendar() {
    if (calendarButton.disabled) return;
    calendarButton.disabled = true;
    calendar.textContent = 'Loading the calendar…';
    try {
      const [dividends, bonds] = await readCalendar(listings.length > 0);
      const events = watchlistCalendar(dividends || [], bonds || [], listings);
      calendar.innerHTML = `<h3>Declared dividends</h3>
        ${events.upcomingDividends.length ? `<ul>${events.upcomingDividends.map(event => `<li>
          <strong>${esc(event.symbol)}</strong>${event.amount === null ? '' : ' · ' + esc(shortMoney(event.amount, event.currency)) + ' per unit'}
          ${event.exDate ? ' · Ex-date ' + esc(event.exDate) : ''}${event.paymentDate ? ' · Payment ' + esc(event.paymentDate) : ''}
        </li>`).join('')}</ul>` : `<p>${dividends ? 'No upcoming declarations for these saved investments.' : 'Dividend declarations are unavailable.'}</p>`}
        <h3>Bond maturities</h3>
        ${events.upcomingMaturities.length ? `<ul>${events.upcomingMaturities.map(event => `<li>
          <strong>${esc(event.name || event.symbol || event.id)}</strong> · Matures ${esc(event.maturity)}
        </li>`).join('')}</ul>` : `<p>${bonds ? 'No upcoming maturities for these saved investments.' : 'Bond maturities are unavailable.'}</p>`}`;
    } finally {
      calendarButton.disabled = false;
    }
  }

  async function run(button, action, success) {
    if (busy) return;
    busy = true;
    if (button) button.disabled = true;
    status.textContent = 'Working…';
    try {
      await action();
      status.textContent = success;
    } catch (error) {
      status.textContent = error.message || 'Your price targets could not be updated.';
    } finally {
      busy = false;
      if (button?.isConnected) button.disabled = false;
    }
  }

  page.addEventListener('submit', event => {
    event.preventDefault();
    const values = new FormData(event.target);
    const listing = listings.find(item => item.instrument_id === values.get('listing'));
    if (!listing) return;
    void run(event.submitter, async () => {
      await create({
        instrument_id: listing.instrument_id,
        symbol: listing.instrument_symbol,
        exchange: listing.instrument_exchange,
        currency: listing.instrument_currency,
        direction: values.get('direction'),
        target_price: values.get('target')
      });
      await refresh();
    }, 'Price target saved.');
  });

  page.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button === calendarButton) {
      void refreshCalendar();
      return;
    }
    if (button === checkButton) {
      void run(button, async () => {
        results = new Map();
        renderTargets();
        button.disabled = true;
        const symbols = [...new Set(targets.filter(target => target.active).map(target => target.symbol))];
        results = evaluatePriceTargets(targets, await readQuotes(symbols));
        renderTargets();
      }, 'Price check complete.');
      return;
    }
    const id = button.dataset.priceToggle || button.dataset.priceRemove;
    const target = targets.find(item => item.id === id);
    if (!target) return;
    const removing = Boolean(button.dataset.priceRemove);
    void run(button, async () => {
      if (removing) await remove(id);
      else await toggle(id, !target.active);
      results.delete(id);
      await refresh();
    }, removing ? 'Price target removed.' : target.active ? 'Price target paused.' : 'Price target resumed.');
  });

  void run(null, async () => {
    await refresh();
    if (calendarButton) void refreshCalendar();
  }, '');
}
