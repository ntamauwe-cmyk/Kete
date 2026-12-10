const feeSources = {
  VTI: 'https://investor.vanguard.com/investment-products/list/etfs',
  VOO: 'https://investor.vanguard.com/investment-products/list/etfs',
  VXUS: 'https://investor.vanguard.com/investment-products/list/etfs',
  BND: 'https://investor.vanguard.com/investment-products/list/etfs',
  VT: 'https://investor.vanguard.com/investment-products/list/etfs',
  SCHD: 'https://www.schwabassetmanagement.com/products/schd',
  QQQM: 'https://www.invesco.com/us/en/financial-products/etfs/invesco-nasdaq-100-etf.html',
  IVV: 'https://www.ishares.com/us/products/239726/ishares-core-sp-500-etf',
  SGOV: 'https://www.ishares.com/us/products/314116/ishares-0-3-month-treasury-bond-etf',
};

const currency = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});

function feeAmount(amount, feeRate) {
  return currency.format((amount * feeRate) / 100);
}

function groupsFor(list, key) {
  const groups = new Map();
  list.forEach((fund) => groups.set(fund[key], (groups.get(fund[key]) || 0) + 1));
  return [...groups.entries()]
    .map(([name, count]) => `<span class="analytics-tag"><strong>${name}</strong><small>${count} of ${list.length} funds</small></span>`)
    .join('');
}

export function renderCompareAnalytics(list) {
  const amount = 10000;
  const feeRates = list.map((fund) => Number(fund.fee) || 0);
  const averageFee = feeRates.reduce((sum, fee) => sum + fee, 0) / feeRates.length;
  const lowestFee = Math.min(...feeRates);
  const highestFee = Math.max(...feeRates);
  const annualCost = (amount * averageFee) / 100;
  const annualSpread = (amount * (highestFee - lowestFee)) / 100;
  const maximumBar = Math.max(...feeRates, 0.001);

  const feeRows = [...list]
    .sort((first, second) => first.fee - second.fee)
    .map((fund) => {
      const fee = Number(fund.fee) || 0;
      const feeUrl = feeSources[fund.ticker];
      return `<div class="analytics-fee-row" data-fee-row data-fee-rate="${fee}">
        <div class="analytics-fee-identity"><strong>${fund.ticker}</strong><span>${fund.short}</span></div>
        <div class="analytics-fee-track" aria-hidden="true"><span data-fee-bar style="width:${(fee / maximumBar) * 100}%"></span></div>
        <div class="analytics-fee-result"><span>${fee.toFixed(2)}% annual fee</span><strong data-fee-cost>${feeAmount(amount, fee)}</strong><small>per year at this amount</small></div>
        <a class="analytics-source" href="${feeUrl || '#'}" target="_blank" rel="noopener noreferrer" ${feeUrl ? '' : 'aria-disabled="true"'}>Issuer source</a>
      </div>`;
    })
    .join('');

  return `<section class="compare-analytics" aria-labelledby="analyticsTitle">
    <div class="analytics-header">
      <div>
        <div class="analytics-kicker">Cost and exposure</div>
        <h2 id="analyticsTitle">What the fund fee means in dollars</h2>
        <p>Compare the published expense ratios against the amount you enter. Fund fees are reflected in fund returns, not billed as a separate Kete charge.</p>
      </div>
      <label class="analytics-amount-label" for="compareAmount">Investment amount <span>USD</span>
        <span class="analytics-amount-input"><span>$</span><input id="compareAmount" type="number" min="0" max="1000000000" step="100" value="10000" inputmode="decimal" aria-describedby="analyticsMethod"></span>
      </label>
    </div>

    <div class="analytics-metrics" aria-live="polite">
      <div><span>Equal-split fee rate</span><strong id="analyticsAverageFee">${averageFee.toFixed(3)}%</strong></div>
      <div><span>Estimated annual fund fees</span><strong id="analyticsAnnualCost">${currency.format(annualCost)}</strong></div>
      <div><span>Annual cost gap across funds</span><strong id="analyticsAnnualSpread">${currency.format(annualSpread)}</strong></div>
    </div>

    <div class="analytics-chart-heading"><h3>Estimated cost by fund</h3><span>Lower expense ratio · higher expense ratio</span></div>
    <div class="analytics-fee-list">${feeRows}</div>

    <div class="analytics-exposure">
      <div><h3>Asset classes</h3><p>Fund count, not portfolio weighting</p><div class="analytics-tags">${groupsFor(list, 'asset')}</div></div>
      <div><h3>Market regions</h3><p>Fund labels, not underlying holdings</p><div class="analytics-tags">${groupsFor(list, 'region')}</div></div>
    </div>

    <p class="analytics-method" id="analyticsMethod">Estimate assumes an equal cash allocation across the selected funds and a constant balance for one year. It excludes trading, FX, tax and provider costs. Expense ratios come from issuer pages and should be checked against each fund’s latest prospectus.</p>
  </section>`;
}

function refreshCompareAnalytics(input) {
  const rows = [...document.querySelectorAll('[data-fee-row]')];
  if (!rows.length) return;

  const amount = Math.min(1_000_000_000, Math.max(0, Number(input.value) || 0));
  const rates = rows.map((row) => Number(row.dataset.feeRate) || 0);
  const averageFee = rates.reduce((sum, fee) => sum + fee, 0) / rates.length;
  const lowestFee = Math.min(...rates);
  const highestFee = Math.max(...rates);
  const maximumFee = Math.max(...rates, 0.001);

  rows.forEach((row) => {
    const fee = Number(row.dataset.feeRate) || 0;
    row.querySelector('[data-fee-cost]').textContent = feeAmount(amount, fee);
    row.querySelector('[data-fee-bar]').style.width = `${(fee / maximumFee) * 100}%`;
  });

  document.getElementById('analyticsAverageFee').textContent = `${averageFee.toFixed(3)}%`;
  document.getElementById('analyticsAnnualCost').textContent = feeAmount(amount, averageFee);
  document.getElementById('analyticsAnnualSpread').textContent = feeAmount(amount, highestFee - lowestFee);
}

document.addEventListener('input', (event) => {
  if (event.target.id === 'compareAmount') refreshCompareAnalytics(event.target);
});

document.addEventListener('change', (event) => {
  if (event.target.id === 'compareAmount') refreshCompareAnalytics(event.target);
});
