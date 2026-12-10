export function mountSecResearch(host, { request }) {
  host.innerHTML = `<section class="investor-page company-research">
    <header class="investor-heading">
      <div><h1>U.S. issuer filings</h1><p>Explore annual figures reported in SEC EDGAR filings.</p></div>
      <button class="investor-quiet" type="button" data-view="research">Back to company research</button>
    </header>
    <form class="research-search planning-form">
      <label>Company name or ticker<input name="query" type="search" maxlength="80" required placeholder="Search U.S. issuer filings"></label>
      <button class="investor-primary" type="submit">Find issuers</button>
    </form>
    <p role="status" aria-live="polite"></p>
    <div class="research-layout">
      <section class="research-directory investor-panel" aria-label="SEC issuers"><h2>Issuers</h2><ul></ul></section>
      <section class="research-profile investor-panel" aria-label="Annual financial figures" hidden>
        <h2></h2>
        <section data-annual-revenue><h3>Annual reported revenue</h3>
          <p data-report-amount></p><p data-report-period></p>
          <a target="_blank" rel="noopener noreferrer">View revenue in SEC filing</a>
        </section>
        <section data-annual-profit><h3>Annual reported net income</h3>
          <p data-report-amount></p><p data-report-period></p>
          <a target="_blank" rel="noopener noreferrer">View net income in SEC filing</a>
        </section>
        <section data-return-on-equity><h3>Annual return on equity</h3>
          <p data-report-amount></p><p data-report-period></p>
          <a target="_blank" rel="noopener noreferrer">View inputs in SEC filing</a>
        </section>
        <section data-debt-to-equity><h3>Debt-to-equity ratio</h3>
          <p data-report-amount></p><p data-report-period></p>
          <a target="_blank" rel="noopener noreferrer">View debt and equity in SEC filing</a>
        </section>
        <section data-annual-income-statement><h3>Annual income statement</h3>
          <p data-statement-period></p>
          <div class="investor-table-wrap" data-statement-lines hidden>
            <table class="investor-table"><thead><tr><th scope="col">Reported line item</th><th scope="col">Value</th></tr></thead><tbody></tbody></table>
          </div>
          <a target="_blank" rel="noopener noreferrer">Read the full income statement in SEC EDGAR</a>
        </section>
        <section data-annual-balance-sheet><h3>Annual balance sheet</h3>
          <p data-statement-period></p><p data-balance-check></p>
          <div class="investor-table-wrap" data-statement-lines hidden>
            <table class="investor-table"><thead><tr><th scope="col">Reported line item</th><th scope="col">Value</th></tr></thead><tbody></tbody></table>
          </div>
          <a target="_blank" rel="noopener noreferrer">Read the full balance sheet in SEC EDGAR</a>
        </section>
        <section data-annual-cash-flow><h3>Annual cash flow statement</h3>
          <p data-statement-period></p>
          <div class="investor-table-wrap" data-statement-lines hidden>
            <table class="investor-table"><thead><tr><th scope="col">Reported line item</th><th scope="col">Value</th></tr></thead><tbody></tbody></table>
          </div>
          <a target="_blank" rel="noopener noreferrer">Read the full cash flow statement in SEC EDGAR</a>
        </section>
      </section>
    </div>
  </section>`;
  const page = host.querySelector('.company-research');
  const form = page.querySelector('form');
  const results = page.querySelector('.research-directory ul');
  const status = page.querySelector('[role="status"]');
  const detail = page.querySelector('.research-profile');
  let version = 0;
  const money = (value, currency) => new Intl.NumberFormat('en', {
    style: 'currency', currency, currencyDisplay: 'code'
  }).format(value);

  function showFigure(selector, report, unavailable) {
    const section = detail.querySelector(selector);
    section.querySelector('[data-report-amount]').textContent = report
      ? money(report.value, report.currency)
      : unavailable;
    section.querySelector('[data-report-period]').textContent = report
      ? `Reporting period ${report.start} to ${report.end}. Filed ${report.filed} · ${report.form}.`
      : '';
    const link = section.querySelector('a');
    link.hidden = !report;
    if (report) link.href = report.sourceUrl;
  }

  function showStatement(selector, report, unavailable) {
    const section = detail.querySelector(selector);
    section.querySelector('[data-statement-period]').textContent = report
      ? `Selected items ${report.start ? `for ${report.start} to ${report.end}` : `as of ${report.end}`}. Filed ${report.filed} · ${report.form}.`
      : unavailable;
    section.querySelector('[data-statement-lines]').hidden = !report;
    const link = section.querySelector('a');
    link.hidden = !report;
    if (report) link.href = report.sourceUrl;
    section.querySelector('tbody').replaceChildren(...(report?.lines ?? []).map(item => {
      const row = document.createElement('tr');
      const label = document.createElement('th');
      label.scope = 'row';
      label.textContent = item.label;
      row.append(label);
      row.insertCell().textContent = money(item.value, report.currency);
      return row;
    }));
  }

  async function loadIssuer(issuer) {
    const id = ++version;
    detail.hidden = true;
    status.textContent = 'Loading annual filings…';
    try {
      const {
        name, revenue, profit, incomeStatement, balanceSheet, cashFlow, returnOnEquity, debtToEquity
      } = await request({ cik: issuer.cik });
      if (id !== version || !page.isConnected) return;
      detail.querySelector('h2').textContent = name || issuer.name;
      showFigure('[data-annual-revenue]', revenue, 'Annual revenue is unavailable for this issuer.');
      showFigure('[data-annual-profit]', profit, 'Annual net income is unavailable for this issuer.');
      const roe = detail.querySelector('[data-return-on-equity]');
      roe.querySelector('[data-report-amount]').textContent = returnOnEquity
        ? returnOnEquity.percent.toFixed(2) + '%' : 'Comparable equity and net income are unavailable.';
      roe.querySelector('[data-report-period]').textContent = returnOnEquity
        ? `Net income of ${money(returnOnEquity.netIncome, returnOnEquity.currency)} divided by average parent shareholders’ equity of ${money(returnOnEquity.averageEquity, returnOnEquity.currency)}. Fiscal year ended ${returnOnEquity.end}.`
        : '';
      const roeLink = roe.querySelector('a');
      roeLink.hidden = !returnOnEquity;
      if (returnOnEquity) roeLink.href = returnOnEquity.sourceUrl;
      const leverage = detail.querySelector('[data-debt-to-equity]');
      leverage.querySelector('[data-report-amount]').textContent = debtToEquity
        ? debtToEquity.multiple.toFixed(2) + '×' : 'Comparable debt and positive equity are unavailable.';
      leverage.querySelector('[data-report-period]').textContent = debtToEquity
        ? `Reported current and non-current debt of ${money(debtToEquity.debt, debtToEquity.currency)} divided by equity of ${money(debtToEquity.equity, debtToEquity.currency)} as of ${debtToEquity.end}.`
        : '';
      const leverageLink = leverage.querySelector('a');
      leverageLink.hidden = !debtToEquity;
      if (debtToEquity) leverageLink.href = debtToEquity.sourceUrl;
      showStatement('[data-annual-income-statement]', incomeStatement, 'Comparable SEC income statement lines are unavailable.');
      showStatement('[data-annual-balance-sheet]', balanceSheet, 'Comparable SEC balance sheet lines are unavailable.');
      showStatement('[data-annual-cash-flow]', cashFlow, 'Comparable SEC cash flow lines are unavailable.');
      detail.querySelector('[data-balance-check]').textContent = balanceSheet?.totalsMatch === true
        ? 'Reported assets match reported liabilities and equity.'
        : balanceSheet?.totalsMatch === false ? 'The reported totals differ. Review the original filing.' : '';
      detail.hidden = false;
      status.textContent = '';
    } catch (error) {
      if (id === version) status.textContent = error.message || 'The annual filing could not be loaded.';
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const id = ++version;
    const submit = form.querySelector('button');
    submit.disabled = true;
    results.replaceChildren();
    detail.hidden = true;
    status.textContent = 'Searching SEC listings…';
    try {
      const { issuers } = await request({ q: form.elements.query.value.trim() });
      if (id !== version || !page.isConnected) return;
      for (const issuer of issuers) {
        const row = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = `${issuer.name} · ${issuer.ticker} · ${issuer.exchange}`;
        button.addEventListener('click', () => loadIssuer(issuer));
        row.append(button);
        results.append(row);
      }
      status.textContent = issuers.length ? '' : 'No SEC issuers match this search.';
    } catch (error) {
      if (id === version) status.textContent = error.message || 'SEC issuer search could not be loaded.';
    } finally {
      submit.disabled = false;
    }
  });
}
