import { crossRates, referenceAgeDays } from './reference-fx.js';

const ecbPage = 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
const formatter = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 7 });
const names = new Intl.DisplayNames(undefined, { type: 'currency' });

export async function mountFxWorkspace(host) {
  host.innerHTML = `<section class="investor-page">
    <header class="investor-heading">
      <div><span class="investor-kicker">MARKETS</span><h1>Currency reference rates</h1></div>
      <button class="investor-quiet" type="button" data-view="explore">Back to market directory</button>
    </header>
    <section class="investor-panel provider-section">
      <p>The European Central Bank publishes these rates for market research. Your provider sets the exchange rate for your transaction. The source data is freely available from the <a href="${ecbPage}" target="_blank" rel="noopener noreferrer">European Central Bank</a>.</p>
      <p data-fx-status role="status">Loading the latest ECB publication…</p>
      <button class="investor-quiet" type="button" data-fx-retry hidden>Try again</button>
      <div data-fx-body hidden></div>
    </section>
  </section>`;
  const status = host.querySelector('[data-fx-status]');
  const body = host.querySelector('[data-fx-body]');
  const retry = host.querySelector('[data-fx-retry]');

  async function load() {
    status.textContent = 'Loading the latest ECB publication…';
    retry.hidden = true;
    try {
      const response = await fetch('/api/reference-fx');
      if (!response.ok) throw new Error('Reference rates are unavailable.');
      const { date, rates } = await response.json();
      const codes = Object.keys(rates).filter(code => /^[A-Z]{3}$/.test(code)).sort();
      const age = referenceAgeDays(date);
      status.textContent = `ECB publication ${date}.${age > 6 ? ` Latest available reference is ${age} days old.` : ''}`;
      body.innerHTML = `<label>Base currency
        <select data-fx-base>${codes.map(code => `<option value="${code}">${code}</option>`).join('')}</select>
      </label><p data-fx-basis></p>
      <div class="investor-table-wrap"><table class="investor-table"><thead>
        <tr><th scope="col">Currency</th><th scope="col" data-fx-direction>Units per EUR</th></tr>
      </thead><tbody></tbody></table></div>`;
      const base = body.querySelector('[data-fx-base]');
      const basis = body.querySelector('[data-fx-basis]');
      const direction = body.querySelector('[data-fx-direction]');
      const rows = body.querySelector('tbody');
      const render = () => {
        const selected = base.value;
        direction.textContent = `Units per ${selected}`;
        basis.textContent = selected === 'EUR'
          ? 'Direct ECB reference rates.'
          : 'Cross-rates calculated by Kete from the ECB’s EUR reference rates.';
        rows.replaceChildren(...crossRates(rates, selected).map(({ currency, rate }) => {
          const row = document.createElement('tr');
          row.insertCell().textContent = `${currency} · ${names.of(currency)}`;
          row.insertCell().textContent = formatter.format(rate);
          return row;
        }));
      };
      base.value = codes.includes('USD') ? 'USD' : 'EUR';
      base.addEventListener('change', render);
      render();
      body.hidden = false;
    } catch {
      status.textContent = 'ECB reference rates could not be loaded.';
      retry.hidden = false;
    }
  }

  retry.addEventListener('click', load);
  await load();
}
