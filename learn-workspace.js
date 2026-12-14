const investmentTypes = [
  {
    name: 'Stocks',
    summary: 'A stock gives you a small ownership stake in a company.',
    details: 'Your return can come from a higher share price or dividends the company chooses to pay. The share price can fall and dividends can change.',
    check: 'Read how the company earns money, its latest financial statements and the price you are paying.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/save-and-invest/learn-about-investment-options'
  },
  {
    name: 'Exchange-traded funds (ETFs)',
    summary: 'An ETF lets you buy a share of a fund that holds a group of investments.',
    details: 'An ETF trades on an exchange. Some follow a broad index, while others focus on one market, industry or strategy. Its price can move above or below the value of its holdings.',
    check: 'Open the fund fact sheet and check its holdings, annual fund expenses and trading spread.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/exchange-traded-fund-etf'
  },
  {
    name: 'Corporate bonds',
    summary: 'Buying a corporate bond is like lending money to a company.',
    details: 'The company agrees to repay the principal on a set date. Many bonds pay interest along the way. Your return depends on the price you pay and whether the company makes those payments.',
    check: 'Read the issuer’s credit information, maturity date, payment schedule and early repayment terms.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/bonds-corporate'
  },
  {
    name: 'Government bonds',
    summary: 'A government bond is money lent to a government under agreed terms.',
    details: 'Many government bonds pay interest and return the principal on a set date. If you sell before that date, changes in interest rates can affect what you receive. Currency movements can affect your return on a foreign bond.',
    check: 'Review the issuing government, currency, maturity, yield and available resale market.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/bonds-or-fixed-income-products/bonds'
  },
  {
    name: 'Debentures',
    summary: 'A debenture is a debt instrument issued under legal terms that spell out repayment.',
    details: 'The term varies by market. Some debentures rely on the issuer’s ability to pay, while others have collateral. The offer document explains what backs it and who gets paid first if the issuer defaults.',
    check: 'Check collateral, repayment priority, maturity and the issuer’s ability to meet payments.',
    source: 'https://www.investor.gov/glossary-term-categories/bond?gid=1&page=0'
  },
  {
    name: 'Mutual funds',
    summary: 'A mutual fund pools money from many investors to buy a collection of investments.',
    details: 'A fund manager follows the stated investment objective. Purchases and withdrawals typically use the fund’s next calculated share value, subject to its dealing terms.',
    check: 'Check the offer document for the minimum contribution, ongoing expenses and how long a withdrawal takes.',
    source: 'https://www.investor.gov/introduction-investing/investing-basics/investment-products/mutual-funds-and-exchange-traded-funds-etfs/mutual-funds'
  },
  {
    name: 'Treasury bills',
    summary: 'Treasury bills are short-term loans to a government.',
    details: 'Nigerian Treasury bills are issued at a discount. If you hold to maturity and the issuer pays as agreed, your return is the difference between the purchase price and the maturity payment.',
    check: 'Check the purchase price, maturity payment, term and how the provider quotes the yield.',
    source: 'https://www.cbn.gov.ng/FAQS/index.html'
  }
];

const currencies = ['NGN', 'USD', 'GHS', 'KES', 'ZAR'];

export function estimateAnnualFundCost(amount, rate) {
  if (!Number.isFinite(amount) || amount < 0 || amount > 1e12 || !Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new RangeError('Enter an investment amount and an annual expense ratio between 0% and 100%.');
  }
  return amount * (rate / 100);
}

export function mountLearnWorkspace(host) {
  host.innerHTML = `<section class="investor-page learn-workspace">
    <header class="investor-heading"><div><h1>Learn</h1>
      <p>Know what you own. Two minutes each.</p></div></header>
    <div class="learn-workspace-grid">
      <section class="investor-panel learn-instruments"><h2>Investment types</h2>
        ${investmentTypes.map((item, index) => `<details><summary><span class="learn-dot learn-dot-${index % 6}" aria-hidden="true">${item.name.slice(0, 1)}</span>${item.name}</summary>
          <p><strong>${item.summary}</strong></p><p>${item.details}</p>
          <p class="learn-check"><strong>Check first</strong><br>${item.check}</p>
          <a href="${item.source}" target="_blank" rel="noopener noreferrer">Read the source<span class="sr-only"> for ${item.name}</span> ↗</a>
        </details>`).join('')}
      </section>
      <section class="investor-panel learn-cost"><h2>Annual fund expenses</h2>
        <p>Enter the annual expense ratio from the ETF or mutual fund’s prospectus. The default values are an example.</p>
        <form class="planning-form" data-fund-cost>
          <div class="planning-fields">
            <label>Currency<select name="currency">${currencies.map(code => `<option>${code}</option>`).join('')}</select></label>
            <label>Investment amount<input name="amount" type="number" min="0" max="1000000000000" step="0.01" value="100000" required></label>
            <label>Annual expense ratio (%)<input name="rate" type="number" min="0" max="100" step="0.0001" value="0.15" required></label>
          </div>
          <button type="submit" class="investor-primary">Calculate annual cost</button>
        </form>
        <p class="learn-cost-result" data-cost-result role="status" aria-live="polite"></p>
        <p>The estimate assumes the investment stays at the same value for one year. Fund expenses generally come out of the fund’s assets. Brokerage, Kete, currency conversion, and tax costs are separate.</p>
        <a href="https://www.investor.gov/introduction-investing/investing-basics/glossary/mutual-fund-fees-and-expenses" target="_blank" rel="noopener noreferrer">Read about fund expenses ↗</a>
      </section>
    </div>
  </section>`;
  const form = host.querySelector('[data-fund-cost]');
  const result = host.querySelector('[data-cost-result]');
  const render = () => {
    const currency = form.elements.currency.value;
    const amount = form.elements.amount.valueAsNumber;
    const rate = form.elements.rate.valueAsNumber;
    try {
      const cost = estimateAnnualFundCost(amount, rate);
      const money = new Intl.NumberFormat('en-NG', {style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2});
      result.textContent = `About ${money.format(cost)} a year for every ${money.format(amount)} you keep invested.`;
    } catch (error) {
      result.textContent = error.message;
    }
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    render();
  });
  form.addEventListener('input', () => { result.textContent = 'Select Calculate annual cost to update the estimate.'; });
  render();
}
