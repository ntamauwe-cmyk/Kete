// Portfolio health: an explainable, rule-based description of recorded holdings against the investor's
// stated risk band. It describes the portfolio; it never recommends buying or selling a specific investment.
// Each currency is assessed on its own because Kete does not combine currencies without a dated rate.

export const healthLimits = Object.freeze({
  largestHolding: { good: 20, review: 35 },          // % of the currency portfolio in one holding
  effectiveHoldings: { good: 8, review: 4 },         // 1 / Herfindahl index of holding weights
  growthShare: {                                     // % in stocks and ETFs, by stated risk band
    conservative: [0, 40],
    balanced: [30, 70],
    growth: [50, 100]
  },
  reviewMargin: 15                                   // points outside the band before a mismatch is serious
});

const weights = { concentration: 35, diversification: 25, riskFit: 30, pricing: 10 };
const growthAssets = new Set(['stock', 'etf']);
const incomeAssets = new Set(['bond', 'debenture']);
const bandNames = { conservative: 'Conservative', balanced: 'Balanced', growth: 'Growth' };
const pct = value => `${value.toFixed(1)}%`;

export const healthDisclaimer = 'This health check describes your recorded holdings using fixed Kete rules. It is not personal advice or a recommendation to buy or sell any investment. Discuss changes with a licensed adviser if you are unsure.';

function grade(points) {
  if (points >= 80) return 'Good';
  if (points >= 60) return 'Fair';
  return 'Needs attention';
}

function concentration(rows) {
  const largest = rows[0];
  const share = largest.weight;
  const { good, review } = healthLimits.largestHolding;
  const status = share <= good ? 'pass' : share <= review ? 'review' : 'concern';
  return {
    id: 'concentration', title: 'Largest single holding', status, measured: pct(share),
    explanation: `${largest.symbol} is ${pct(share)} of this portfolio. Kete flags one holding above ${good}% for review and above ${review}% as a concentration concern, because a single issuer’s problems would then move the whole portfolio.`,
    review: status === 'pass' ? '' : `Check whether a ${pct(share)} position in ${largest.symbol} matches how much you are prepared to lose if that one investment falls sharply.`
  };
}

function diversification(rows) {
  const effective = 1 / rows.reduce((sum, row) => sum + (row.weight / 100) ** 2, 0);
  const { good, review } = healthLimits.effectiveHoldings;
  const status = effective >= good ? 'pass' : effective >= review ? 'review' : 'concern';
  return {
    id: 'diversification', title: 'Spread across holdings', status, measured: `${effective.toFixed(1)} effective of ${rows.length}`,
    explanation: `Weighting by size, your ${rows.length} holding${rows.length === 1 ? '' : 's'} behave like ${effective.toFixed(1)} equally sized ones. Kete looks for at least ${good}; below ${review} the portfolio depends heavily on a few positions.`,
    review: status === 'pass' ? '' : 'Consider whether the portfolio is spread across enough issuers, sectors and markets for your goals. A diversified fund can add spread in a single holding.'
  };
}

function riskFit(rows, band) {
  if (!Object.hasOwn(healthLimits.growthShare, band ?? '')) {
    return { id: 'riskFit', title: 'Fit with your risk profile', status: 'unknown', measured: 'No risk profile',
      explanation: 'Complete the risk questionnaire in Plan so Kete can compare your mix of growth and income investments with your stated risk band.',
      review: '' };
  }
  const unknown = rows.filter(row => !growthAssets.has(row.asset) && !incomeAssets.has(row.asset));
  if (unknown.length) {
    return { id: 'riskFit', title: 'Fit with your risk profile', status: 'unknown', measured: 'Unclassified holdings',
      explanation: `${unknown.map(row => row.symbol).join(', ')} ${unknown.length === 1 ? 'has' : 'have'} no recognised asset class, so the mix cannot be measured.`, review: '' };
  }
  const growth = rows.filter(row => growthAssets.has(row.asset)).reduce((sum, row) => sum + row.weight, 0);
  const [low, high] = healthLimits.growthShare[band];
  const gap = growth < low ? low - growth : growth > high ? growth - high : 0;
  const status = gap === 0 ? 'pass' : gap <= healthLimits.reviewMargin ? 'review' : 'concern';
  const direction = growth > high ? 'more' : 'less';
  return {
    id: 'riskFit', title: 'Fit with your risk profile', status, measured: `${pct(growth)} growth assets`,
    explanation: `Stocks and ETFs make up ${pct(growth)}; bonds and debentures make up ${pct(100 - growth)}. Kete’s range for a ${bandNames[band]} profile is ${low}% to ${high}% in growth assets. ETFs count as growth assets, so a bond ETF makes this share look higher than it is.`,
    review: status === 'pass' ? '' : `Your portfolio carries ${direction} market risk than your ${bandNames[band]} answers describe. Review whether your answers or your holdings better reflect your situation.`
  };
}

function pricing(group) {
  const status = group.priced === group.count ? 'pass' : group.priced === 0 ? 'concern' : 'review';
  return {
    id: 'pricing', title: 'Current prices available', status, measured: `${group.priced} of ${group.count} priced`,
    explanation: status === 'pass'
      ? 'Every holding has a provider price, so weights use current market value.'
      : 'Some holdings have no current provider price, so weights use your recorded cost. Results may differ from market value.',
    review: ''
  };
}

const statusPoints = { pass: 100, review: 50, concern: 0 };

// holdings: output of valueHoldings().holdings; riskBand: 'conservative' | 'balanced' | 'growth' | null.
export function assessPortfolioHealth(holdings, riskBand) {
  const groups = new Map();
  for (const holding of holdings) {
    if (!(holding.units > 0)) continue;
    const group = groups.get(holding.currency) || { currency: holding.currency, items: [], priced: 0, count: 0 };
    group.items.push(holding);
    group.count++;
    if (holding.marketValue !== null && holding.marketValue !== undefined) group.priced++;
    groups.set(holding.currency, group);
  }

  const portfolios = [...groups.values()].map(group => {
    const marketBasis = group.priced === group.count;
    const rows = group.items.map(item => ({ symbol: item.symbol, asset: item.asset, value: marketBasis ? item.marketValue : item.cost }));
    const total = rows.reduce((sum, row) => sum + (row.value > 0 ? row.value : 0), 0);
    if (!(total > 0)) {
      return { currency: group.currency, basis: null, score: null, grade: null, checks: [],
        note: 'These holdings have no positive cost or market value to measure.' };
    }
    for (const row of rows) row.weight = (Math.max(row.value, 0) / total) * 100;
    rows.sort((a, b) => b.weight - a.weight || a.symbol.localeCompare(b.symbol));
    const checks = [concentration(rows), diversification(rows), riskFit(rows, riskBand), pricing(group)];
    const scored = checks.filter(check => check.status in statusPoints);
    const weight = scored.reduce((sum, check) => sum + weights[check.id], 0);
    const score = Math.round(scored.reduce((sum, check) => sum + weights[check.id] * statusPoints[check.status], 0) / weight);
    const missing = checks.filter(check => check.status === 'unknown').map(check => check.title.toLowerCase());
    return {
      currency: group.currency, basis: marketBasis ? 'market value' : 'recorded cost', score, grade: grade(score), checks,
      note: missing.length ? `Score excludes ${missing.join(' and ')} until the missing information is available.` : ''
    };
  });

  return {
    portfolios,
    currencyNote: portfolios.length > 1
      ? `Your holdings are in ${portfolios.length} currencies. Each currency is checked separately; Kete does not combine them without a dated exchange rate, and currency movements add risk of their own.`
      : ''
  };
}

const healthStatus = { pass: 'Within range', review: 'Review', concern: 'Concern', unknown: 'Not measured' };

// Portfolio page panel. escape must HTML-escape any value.
// afterChecks(portfolio) may add markup under a currency's checks, such as the model-plan comparison.
export function portfolioHealthPanel(holdings, { riskBand, riskBandError = false, escape: esc, afterChecks = () => '' }) {
  const { portfolios, currencyNote } = assessPortfolioHealth(holdings, riskBand);
  if (!portfolios.length) return '';
  const sections = portfolios.map(item => `<section class="health-currency" aria-label="${esc(item.currency)} portfolio health">
    <div class="health-score"><span>${esc(item.currency)}${item.basis ? ' · by ' + esc(item.basis) : ''}</span>
      ${item.score === null ? '<strong>—</strong>' : `<strong>${item.score}<small>/100</small></strong><em class="health-grade ${item.grade === 'Good' ? 'good' : item.grade === 'Fair' ? 'fair' : 'low'}">${esc(item.grade)}</em>`}</div>
    ${item.checks.length ? `<ul class="health-checks">${item.checks.map(check => `<li class="health-${check.status}">
      <div><strong>${esc(check.title)}</strong><span class="health-status">${esc(healthStatus[check.status])} · ${esc(check.measured)}</span></div>
      <p>${esc(check.explanation)}</p>${check.review ? `<p class="health-review"><b>To review:</b> ${esc(check.review)}</p>` : ''}</li>`).join('')}</ul>` : ''}
    ${item.checks.length ? afterChecks(item) : ''}
    ${item.note ? `<p class="health-note">${esc(item.note)}</p>` : ''}</section>`).join('');
  const profileNote = riskBandError ? '<p class="health-note">Your risk profile could not be loaded, so fit with your risk profile is not measured.</p>'
    : riskBand ? '' : '<p class="health-note">Risk fit needs your risk profile. <button class="investor-text-button" type="button" data-view="plan">Complete the questionnaire</button></p>';
  return `<section class="investor-panel portfolio-health" aria-labelledby="portfolioHealthTitle">
    <div class="investor-panel-head"><div><span class="investor-kicker">PORTFOLIO HEALTH</span><h2 id="portfolioHealthTitle">Health check</h2></div></div>
    <p class="investor-panel-copy">Four fixed checks: concentration in one holding, spread across holdings, mix against your stated risk profile, and price coverage. Each currency is scored separately.</p>
    ${profileNote}${currencyNote ? `<p class="health-note">${esc(currencyNote)}</p>` : ''}
    <div class="health-grid">${sections}</div>
    <p class="health-disclaimer">${esc(healthDisclaimer)}</p>
  </section>`;
}
