// Personal risk limits (checklist 4.6): investor-set limits checked against recorded holdings, with in-app
// alerts the investor can switch off. Kete sends no emails or push messages for these alerts.
export const bandDefaults = Object.freeze({
  conservative: { max_holding_pct: 15, max_growth_pct: 40, min_holdings: 8 },
  balanced: { max_holding_pct: 20, max_growth_pct: 70, min_holdings: 6 },
  growth: { max_holding_pct: 30, max_growth_pct: 100, min_holdings: 4 }
});
const growthAssets = new Set(['stock', 'etf']);

export function defaultLimits(riskBand) {
  return { ...(bandDefaults[riskBand] || bandDefaults.balanced), alerts_enabled: true };
}

export function validateLimits(input) {
  const limits = {
    max_holding_pct: Number(input.max_holding_pct),
    max_growth_pct: Number(input.max_growth_pct),
    min_holdings: Number(input.min_holdings),
    alerts_enabled: input.alerts_enabled === true || input.alerts_enabled === 'on'
  };
  if (!Number.isFinite(limits.max_holding_pct) || limits.max_holding_pct < 5 || limits.max_holding_pct > 100) throw new RangeError('Set the largest holding limit between 5% and 100%.');
  if (!Number.isFinite(limits.max_growth_pct) || limits.max_growth_pct < 0 || limits.max_growth_pct > 100) throw new RangeError('Set the growth-asset limit between 0% and 100%.');
  if (!Number.isInteger(limits.min_holdings) || limits.min_holdings < 1 || limits.min_holdings > 50) throw new RangeError('Set the minimum number of holdings between 1 and 50.');
  limits.max_holding_pct = Math.round(limits.max_holding_pct * 100) / 100;
  limits.max_growth_pct = Math.round(limits.max_growth_pct * 100) / 100;
  return limits;
}

// Breaches per currency. Weights use market value when every holding in that currency is priced, else recorded cost.
export function checkLimits(holdings, limits) {
  const groups = new Map();
  for (const row of holdings) {
    if (!(row.units > 0)) continue;
    if (!groups.has(row.currency)) groups.set(row.currency, []);
    groups.get(row.currency).push(row);
  }
  const results = [];
  for (const [currency, rows] of groups) {
    const priced = rows.every(row => row.marketValue !== null && row.marketValue !== undefined);
    const value = row => Math.max(priced ? row.marketValue : row.cost, 0);
    const total = rows.reduce((sum, row) => sum + value(row), 0);
    if (!(total > 0)) continue;
    const breaches = [];
    const largest = rows.reduce((top, row) => (value(row) > value(top) ? row : top), rows[0]);
    const largestPct = (value(largest) / total) * 100;
    if (largestPct > limits.max_holding_pct) breaches.push({ limit: 'max_holding_pct', text: `${largest.symbol} is ${largestPct.toFixed(1)}% of your ${currency} holdings, above your ${limits.max_holding_pct}% limit.` });
    const growthPct = (rows.filter(row => growthAssets.has(row.asset)).reduce((sum, row) => sum + value(row), 0) / total) * 100;
    if (growthPct > limits.max_growth_pct) breaches.push({ limit: 'max_growth_pct', text: `Stocks and ETFs are ${growthPct.toFixed(1)}% of your ${currency} holdings, above your ${limits.max_growth_pct}% limit.` });
    if (rows.length < limits.min_holdings) breaches.push({ limit: 'min_holdings', text: `You hold ${rows.length} investment${rows.length === 1 ? '' : 's'} in ${currency}, fewer than your minimum of ${limits.min_holdings}.` });
    results.push({ currency, basis: priced ? 'market value' : 'recorded cost', breaches });
  }
  return results;
}

// escape must HTML-escape any value.
export function limitAlertMarkup(holdings, limits, { escape: esc }) {
  if (!limits?.alerts_enabled) return '';
  const breaches = checkLimits(holdings, limits).flatMap(result => result.breaches.map(breach => ({ ...breach, basis: result.basis })));
  if (!breaches.length) return '';
  return `<div class="limit-alert" role="alert"><strong>Outside your risk limits</strong>
    <ul>${breaches.map(breach => `<li>${esc(breach.text)} <small>(by ${esc(breach.basis)})</small></li>`).join('')}</ul>
    <p>Review your holdings or your limits in Your risk limits below. Kete shows this alert only in the app.</p></div>`;
}

// state: { limits: row | null, unavailable: boolean, riskBand }. save(values) and remove() persist; both may throw.
export function mountRiskLimits(host, { state, holdings, save, remove, escape: esc, onChange }) {
  const current = state.limits || defaultLimits(state.riskBand);
  const results = state.limits ? checkLimits(holdings, state.limits) : [];
  host.innerHTML = `<section class="investor-panel risk-limits" aria-labelledby="riskLimitsTitle">
    <div class="investor-panel-head"><div><span class="investor-kicker">RISK MANAGEMENT</span><h2 id="riskLimitsTitle">Your risk limits</h2></div></div>
    <p class="investor-panel-copy">Set limits for your own portfolio. Suggested starting values come from your ${state.riskBand ? esc(state.riskBand) : 'balanced (no questionnaire yet)'} risk profile; you can change them.</p>
    ${state.unavailable ? '<p class="health-note">Saving personal limits needs a Kete database update that is awaiting approval. Your holdings are unaffected.</p>' : ''}
    ${state.loadError ? '<p class="health-note">Your saved limits could not be loaded. Refresh the page to try again; Kete will not overwrite limits it cannot see.</p>' : ''}
    <form class="planning-form risk-limit-form" data-preserve="risk-limits">
      <fieldset ${state.unavailable || state.loadError ? 'disabled' : ''}>
        <legend class="sr-only">Risk limits</legend>
        <div class="planning-fields">
          <label>Largest single holding (%)<input name="max_holding_pct" type="number" min="5" max="100" step="0.5" required value="${esc(Number(current.max_holding_pct))}"></label>
          <label>Most in stocks and ETFs (%)<input name="max_growth_pct" type="number" min="0" max="100" step="0.5" required value="${esc(Number(current.max_growth_pct))}"></label>
          <label>Fewest holdings per currency<input name="min_holdings" type="number" min="1" max="50" step="1" required value="${esc(current.min_holdings)}"></label>
        </div>
        <label class="risk-limit-toggle"><input type="checkbox" name="alerts_enabled" ${current.alerts_enabled ? 'checked' : ''}> Show an alert on my portfolio when a limit is exceeded</label>
        <div class="provider-actions">
          <button class="investor-primary" type="submit">${state.limits ? 'Save limits' : 'Set these limits'}</button>
          <button class="investor-quiet" type="button" data-limits-defaults>Use suggested values</button>
          ${state.limits ? '<button class="investor-quiet" type="button" data-limits-remove>Remove my limits</button>' : ''}
        </div>
      </fieldset>
    </form>
    <p class="verification-status" data-limits-status role="status" aria-live="polite"></p>
    ${state.limits ? `<ul class="health-checks">${results.map(result => `<li class="${result.breaches.length ? 'health-concern' : 'health-pass'}"><div><strong>${esc(result.currency)}</strong><span class="health-status">${result.breaches.length ? `${result.breaches.length} limit${result.breaches.length === 1 ? '' : 's'} exceeded` : 'Within your limits'} · by ${esc(result.basis)}</span></div>${result.breaches.map(breach => `<p>${esc(breach.text)}</p>`).join('')}</li>`).join('')}</ul>` : ''}
  </section>`;
  const form = host.querySelector('form');
  const status = host.querySelector('[data-limits-status]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    let values;
    try { values = validateLimits(Object.fromEntries(new FormData(form))); } catch (error) { status.textContent = error.message; return; }
    form.querySelector('fieldset').disabled = true;
    status.textContent = 'Saving your limits…';
    try { await save(values); delete form.dataset.edited; onChange(); } catch (error) { status.textContent = error.message || 'Your limits could not be saved.'; form.querySelector('fieldset').disabled = false; }
  });
  host.querySelector('[data-limits-defaults]').addEventListener('click', () => {
    const defaults = defaultLimits(state.riskBand);
    for (const key of ['max_holding_pct', 'max_growth_pct', 'min_holdings']) form.elements[key].value = defaults[key];
    status.textContent = 'Suggested values filled in. Save to keep them.';
  });
  host.querySelector('[data-limits-remove]')?.addEventListener('click', async () => {
    form.querySelector('fieldset').disabled = true;
    status.textContent = 'Removing your limits…';
    try { await remove(); delete form.dataset.edited; onChange(); } catch (error) { status.textContent = error.message || 'Your limits could not be removed.'; form.querySelector('fieldset').disabled = false; }
  });
}
