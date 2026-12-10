const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export function companyResearchSymbol(value) {
  const symbol = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return /^[A-Z0-9][A-Z0-9._-]{0,29}\.[A-Z0-9]{2,8}$/.test(symbol) ? symbol : null;
}

export function researchListingSymbol(asset) {
  return asset.assetClass === 'STOCK' ? companyResearchSymbol(asset.symbol) : null;
}

const statementTitles = {
  income: 'Income statement',
  balance: 'Balance sheet',
  cash: 'Cash flow statement'
};

function formatValue(value, unit, format) {
  if (value === null || value === undefined) return '—';
  if (typeof value !== 'number' || !Number.isFinite(value)) return escape(value);
  if (format === 'currency' && /^[A-Z]{3}$/.test(unit || '')) {
    return new Intl.NumberFormat('en', {
      style: 'currency', currency: unit, currencyDisplay: 'code', maximumFractionDigits: 3
    }).format(value);
  }
  const number = new Intl.NumberFormat('en', { maximumFractionDigits: 4 }).format(value);
  return number + (format === 'multiple' ? '×' : unit === '%' || unit === '×' ? escape(unit) : unit ? ' ' + escape(unit) : '');
}

function renderDetail({ source, attribution, company, metrics = [], financials = [], news }) {
  const identity = [company.symbol, company.exchange, company.country, company.sector].filter(Boolean);
  const management = Array.isArray(company.management) ? company.management : [];
  const summaries = metrics.length ? `<dl class="research-metrics">${metrics.map(metric => `
    <div><dt>${escape(metric.label)}</dt><dd>${formatValue(metric.value, metric.unit, metric.format)}</dd>
    <small>${escape([metric.label === 'Market capitalization' && !metric.unit ? 'Currency unavailable' : '',
      metric.asOf || 'Date unavailable', metric.note].filter(Boolean).join(' · '))}</small></div>`).join('')}</dl>`
    : '<p>The provider did not supply key measures for this listing.</p>';
  const statements = Object.entries(statementTitles).map(([type, title]) => {
    const reports = financials.filter(report => report.type === type);
    return `<section class="research-statement"><h3>${title}</h3>
      ${reports.length ? reports.map(report => `<details><summary>${escape(report.period || report.date || 'Reported statement')}${report.currency ? ' · ' + escape(report.currency) : ''}</summary>
        <div class="investor-table-wrap"><table class="investor-table"><thead><tr><th scope="col">Line item</th><th scope="col">Reported value</th></tr></thead>
        <tbody>${report.lines.map(line => `<tr><th scope="row">${escape(line.label)}</th><td>${formatValue(line.value, report.currency, 'currency')}</td></tr>`).join('')}</tbody></table></div>
      </details>`).join('') : '<p>The provider did not supply this statement for the selected listing.</p>'}</section>`;
  }).join('');
  return `<section class="research-profile investor-panel">
    <div class="research-identity"><div><h2>${escape(company.name || company.symbol)}</h2>
      <p>${escape(identity.join(' · '))}</p></div><span>${escape(source)}</span></div>
    <section><h3>Business summary</h3><p>${escape(company.description || 'The provider did not supply a business summary for this listing.')}</p></section>
    <button class="investor-quiet" type="button" data-view="stock-chart" data-company-listing="${escape(company.symbol)}">View price history</button>
    <section><h3>Management</h3>${management.length ? `<ul class="research-management">${management.map(person => `
      <li><strong>${escape(person.name)}</strong><span>${escape(person.role)}</span></li>`).join('')}</ul>`
      : '<p>The provider did not supply management records for this listing.</p>'}</section>
    <section><h3>Financial measures</h3>${summaries}</section>
    <section><h3>Financial statements</h3>${statements}</section>
    <section><h3>Company news</h3>
      ${news?.length ? `<ul>${news.map(item => `<li>
        ${item.url ? `<a href="${escape(item.url)}" rel="noopener noreferrer" target="_blank">${escape(item.title)}</a>` : escape(item.title)}
        <small> · MyStocks Africa · <time datetime="${escape(item.createdAt)}">${escape(new Date(item.createdAt).toLocaleDateString())}</time></small>
      </li>`).join('')}</ul>` : `<p>${Array.isArray(news) ? 'MyStocks has no news for this listing.' : 'Company news is unavailable.'}</p>`}
    </section>
    <p>${escape(attribution)} · <a href="https://partners.mystocks.africa/partners/docs/company-intelligence" rel="noopener noreferrer" target="_blank">Provider data coverage</a></p>
  </section>`;
}

export function mountCompanyResearch(host, { request, selectedSymbol }) {
  host.innerHTML = `<section class="investor-page company-research">
    <header class="investor-heading"><div><h1>Company research</h1>
      <p>Review issuer profiles and reported financial information in the MyStocks Africa research workspace.</p></div>
      <div class="investor-heading-actions">
        <button type="button" class="investor-quiet" data-view="us-filings">U.S. issuer filings</button>
        <button type="button" class="investor-quiet" data-view="${selectedSymbol ? 'explore' : 'providers'}">Back to ${selectedSymbol ? 'market directory' : 'providers'}</button>
      </div></header>
    <form class="research-search planning-form" data-research-search>
      <label>Company or ticker<input name="query" type="search" maxlength="80" placeholder="Search companies or ticker symbols"></label>
      <button class="investor-primary" type="submit">Find companies</button>
    </form>
    <p data-research-status role="status" aria-live="polite"></p>
    <div class="research-layout"><section class="research-directory investor-panel" aria-labelledby="research-directory-heading">
      <h2 id="research-directory-heading">Companies</h2><div data-research-results></div>
    </section><div data-research-detail aria-live="polite"></div></div>
  </section>`;
  const page = host.querySelector('.company-research');
  const form = page.querySelector('[data-research-search]');
  const results = page.querySelector('[data-research-results]');
  const status = page.querySelector('[data-research-status]');
  const detail = page.querySelector('[data-research-detail]');
  let searchVersion = 0;
  let detailVersion = 0;
  let companies = [];

  function renderCompanies() {
    results.innerHTML = `<ul>${companies.map((item, index) => `<li><button type="button" data-research-index="${index}" aria-pressed="false">
      <strong>${escape(item.name)}</strong><span>${escape([item.symbol, item.exchange].filter(Boolean).join(' · '))}</span>
    </button></li>`).join('')}</ul>`;
  }

  async function select(index) {
    const item = companies[index];
    const version = ++detailVersion;
    if (!item) return;
    detail.textContent = 'Loading ' + item.name + '…';
    for (const button of results.querySelectorAll('[data-research-index]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.researchIndex) === index));
    }
    try {
      const response = await request({ symbol: item.symbol });
      if (page.isConnected && version === detailVersion) detail.innerHTML = renderDetail(response);
    } catch (error) {
      if (page.isConnected && version === detailVersion) detail.textContent = error.message || 'The company profile could not be loaded.';
    }
  }

  async function search() {
    const version = ++searchVersion;
    detailVersion++;
    status.textContent = 'Loading the MyStocks Africa company directory…';
    results.replaceChildren();
    detail.replaceChildren();
    try {
      const query = form.elements.query.value.trim();
      const { companies: matches, searchComplete, hasMore } = await request({ q: query });
      if (!page.isConnected || version !== searchVersion) return;
      companies = matches;
      if (!companies.length) {
        status.textContent = searchComplete ? 'No companies match this search.' : 'No matches in the directory pages searched.';
      } else if (!query && hasMore) {
        status.textContent = 'Search by company or ticker to find another listing in the provider directory.';
      } else if (hasMore) {
        status.textContent = searchComplete ? 'Refine your search to see fewer matches.' : 'Showing matches from the provider pages searched.';
      } else status.textContent = '';
      renderCompanies();
      if (companies.length) select(0);
    } catch (error) {
      if (page.isConnected && version === searchVersion) status.textContent = error.message || 'The company directory could not be loaded.';
    }
  }

  form.addEventListener('submit', event => { event.preventDefault(); search(); });
  results.addEventListener('click', event => {
    const button = event.target.closest('[data-research-index]');
    if (button) select(Number(button.dataset.researchIndex));
  });
  if (selectedSymbol) {
    form.elements.query.value = selectedSymbol;
    companies = [{ name: selectedSymbol, symbol: selectedSymbol }];
    renderCompanies();
    select(0);
  } else {
    search();
  }
}
