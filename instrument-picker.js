const typeNames = { STOCK: 'Stock', ETF: 'ETF', BOND: 'Bond or debenture' };

export function mountInstrumentPicker(container, { lookup, choose, stockOnly = false }) {
  container.innerHTML = `<div class="instrument-picker-fields">
    <label>Find an investment<input data-instrument-query type="search" autocomplete="off"
      placeholder="Search company, fund or issuer"></label>
    ${stockOnly ? '' : `<label>Asset class<select data-instrument-class>
      <option value="">All supported assets</option><option value="STOCK">Stocks</option>
      <option value="ETF">ETFs</option><option value="BOND">Bonds and debentures</option>
    </select></label>`}
    <button type="button" class="investor-quiet" data-instrument-search>Search</button>
    </div><p class="instrument-picker-status" role="status" aria-live="polite"></p>
    <ul class="instrument-results" aria-label="Matching investments"></ul>
    <button type="button" class="investor-quiet" data-instrument-more hidden>Show more</button>`;
  const query = container.querySelector('[data-instrument-query]');
  const category = container.querySelector('[data-instrument-class]');
  const result = container.querySelector('.instrument-results');
  const status = container.querySelector('.instrument-picker-status');
  const more = container.querySelector('[data-instrument-more]');
  let cursor;
  let request = 0;
  let delay;
  let listed = new Set();

  async function search(append = false) {
    clearTimeout(delay);
    const version = ++request;
    more.hidden = true;
    if (!append) {
      listed = new Set();
      cursor = '';
      result.replaceChildren();
    }
    status.textContent = 'Searching the instrument catalogue…';
    try {
      const page = await lookup({ search: query.value.trim(), assetClass: stockOnly ? 'STOCK' : category.value, cursor: cursor || '' });
      if (!container.isConnected || version !== request) return;
      for (const item of page.assets) {
        if (!typeNames[item.assetClass]) continue;
        const symbol = item.symbol || (!stockOnly && item.assetClass === 'BOND' ? item.sourceId : '');
        if (!symbol || (!stockOnly && symbol.length > 24)) continue;
        const key = item.assetId || [item.assetClass, item.exchange, symbol].join(':');
        if (listed.has(key)) continue;
        listed.add(key);

        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        const name = document.createElement('strong');
        name.textContent = item.name || symbol;
        const details = document.createElement('span');
        details.textContent = [symbol, item.exchange || item.exchangeMic, item.currency, typeNames[item.assetClass]].filter(Boolean).join(' · ');
        button.append(name, details);
        button.addEventListener('click', () => {
          choose({ ...item, symbol });
          result.querySelectorAll('.is-selected').forEach(node => node.classList.remove('is-selected'));
          button.classList.add('is-selected');
          status.textContent = (item.name || symbol) + ' selected.';
        });
        row.append(button);
        result.append(row);
      }
      cursor = page.nextCursor;
      more.hidden = !cursor;
      status.textContent = listed.size ? 'Choose an investment from the list.' :
        cursor ? 'More listings are available.' : 'No matching investments. Try a company or issuer name.';
    } catch (error) {
      if (!container.isConnected || version !== request) return;
      status.textContent = error.message;
      more.hidden = !append;
    }
  }

  query.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      search();
    }
  });
  query.addEventListener('input', () => {
    ++request;
    clearTimeout(delay);
    more.hidden = true;
    result.replaceChildren();
    delay = setTimeout(search, 300);
  });
  category?.addEventListener('change', () => search());
  container.querySelector('[data-instrument-search]').addEventListener('click', () => search());
  more.addEventListener('click', () => search(true));
  search();
}
