// Model diversification plans (checklist 3.6). Plans are asset-class mixes, never named securities.
// Each plan's growth share sits inside the matching risk band's range in portfolio-health.js.
import { healthLimits } from './portfolio-health.js';

export const assetLabels = { etf: 'ETFs', stock: 'Individual stocks', bond: 'Government bonds and Treasury bills', debenture: 'Corporate bonds and debentures' };
const bandOrder = ['conservative', 'balanced', 'growth'];

export const modelPlans = Object.freeze({
  conservative: {
    name: 'Conservative plan', band: 'conservative',
    mix: { etf: 20, stock: 5, bond: 55, debenture: 20 },
    why: 'Mostly bonds and bills for steadier values and income, with a small share in diversified funds for long-term growth.'
  },
  balanced: {
    name: 'Balanced plan', band: 'balanced',
    mix: { etf: 40, stock: 15, bond: 30, debenture: 15 },
    why: 'An even spread between growth assets and income assets, with funds doing most of the diversifying.'
  },
  growth: {
    name: 'Aggressive plan', band: 'growth',
    mix: { etf: 55, stock: 25, bond: 15, debenture: 5 },
    why: 'Mostly growth assets for long horizons, accepting larger swings, with a bond share to cushion falls.'
  }
});

export const planLimits = 'Model plans are general asset-class mixes based on your stated risk band. They are not personal advice, do not name investments and do not consider tax, fees or your circumstances beyond the questionnaire.';

export const growthShare = mix => mix.etf + mix.stock;

// Suitability: a plan riskier than the investor's stated band needs explicit acknowledgement; no band means no plan.
export function planSuitability(planKey, riskBand) {
  const plan = modelPlans[planKey];
  if (!plan) throw new RangeError('Unknown plan.');
  if (!bandOrder.includes(riskBand)) return { status: 'needs_profile', message: 'Complete the risk questionnaire before choosing a plan.' };
  const gap = bandOrder.indexOf(plan.band) - bandOrder.indexOf(riskBand);
  if (gap === 0) return { status: 'matches', message: `This plan matches your ${riskBand} risk profile.` };
  if (gap < 0) return { status: 'lower_risk', message: `This plan takes less risk than your ${riskBand} profile. It may grow more slowly.` };
  return { status: 'higher_risk', message: `This plan takes more risk than your ${riskBand} answers describe. Confirm you accept larger falls before using it.`, requiresAcknowledgement: true };
}

// Difference between a currency portfolio's current mix and a plan, in that currency. Values come from
// valueHoldings(): market value when every holding is priced, otherwise recorded cost.
export function planGaps(holdings, planKey, currency) {
  const plan = modelPlans[planKey];
  if (!plan) throw new RangeError('Unknown plan.');
  const rows = holdings.filter(row => row.currency === currency && row.units > 0);
  const priced = rows.length > 0 && rows.every(row => row.marketValue !== null && row.marketValue !== undefined);
  const value = row => Math.max(priced ? row.marketValue : row.cost, 0);
  const total = rows.reduce((sum, row) => sum + value(row), 0);
  if (!(total > 0)) return null;
  const current = Object.fromEntries(Object.keys(plan.mix).map(asset => [asset, 0]));
  let other = 0;
  for (const row of rows) {
    if (Object.hasOwn(current, row.asset)) current[row.asset] += value(row);
    else other += value(row);
  }
  const lines = Object.entries(plan.mix).map(([asset, targetPct]) => {
    const currentPct = (current[asset] / total) * 100;
    return { asset, label: assetLabels[asset], currentPct, targetPct, difference: (targetPct / 100) * total - current[asset] };
  });
  return { currency, basis: priced ? 'market value' : 'recorded cost', total, lines, unclassifiedPct: (other / total) * 100 };
}

// Kete cannot place a plan as one order until a provider approves basket orders for Kete customers.
export const executionHandoff = Object.freeze({
  available: false,
  message: 'Placing a whole plan in one step needs your provider to approve basket orders for Kete customers. Until then, use your provider’s order ticket for each change you decide to make.'
});

// Keep plans aligned with the health check: each plan must sit inside its own band's growth range.
export function plansMatchHealthLimits() {
  return Object.values(modelPlans).every(plan => {
    const [low, high] = healthLimits.growthShare[plan.band];
    const total = Object.values(plan.mix).reduce((sum, pct) => sum + pct, 0);
    return total === 100 && growthShare(plan.mix) >= low && growthShare(plan.mix) <= high;
  });
}

const pct = value => `${value.toFixed(1)}%`;

// Health-check link (checklist 3.3): when the mix or spread needs review, compare the currency portfolio with the plan
// for the investor's own risk band. Neutral: it names asset classes and the gap, never an investment or an order.
export function planReviewLink(holdings, riskBand, currency, checks = []) {
  if (!Object.hasOwn(modelPlans, riskBand ?? '')) return null;
  const flagged = checks.filter(check => ['riskFit', 'diversification'].includes(check.id) && ['review', 'concern'].includes(check.status));
  if (!flagged.length) return null;
  const gaps = planGaps(holdings, riskBand, currency);
  if (!gaps) return null;
  const plan = modelPlans[riskBand];
  const current = gaps.lines.filter(line => growthAssetKeys.has(line.asset)).reduce((sum, line) => sum + line.currentPct, 0);
  const differences = gaps.lines
    .map(line => ({ ...line, spread: line.currentPct - line.targetPct }))
    .filter(line => Math.abs(line.spread) >= 5)
    .sort((a, b) => Math.abs(b.spread) - Math.abs(a.spread) || a.asset.localeCompare(b.asset))
    .slice(0, 2);
  return { planKey: riskBand, planName: plan.name, currency, basis: gaps.basis, growthNow: current, growthPlan: growthShare(plan.mix), differences, reasons: flagged.map(check => check.id) };
}
const growthAssetKeys = new Set(['etf', 'stock']);

export function planReviewMarkup(link, { escape: esc }) {
  if (!link) return '';
  const lines = link.differences.map(line => `${esc(line.label)}: ${pct(line.currentPct)} now, ${line.targetPct}% in the plan`).join('; ');
  return `<div class="health-plan-link"><p><b>Compare with your plan:</b> the ${esc(link.planName)} matches your risk profile and holds ${link.growthPlan}% in stocks and ETFs. Your ${esc(link.currency)} holdings have ${pct(link.growthNow)}, measured by ${esc(link.basis)}.${lines ? ` Largest differences: ${lines}.` : ''}</p>
    <button class="investor-text-button" type="button" data-plan-open="${esc(link.planKey)}" data-plan-currency="${esc(link.currency)}">Open the ${esc(link.planName)} for ${esc(link.currency)}</button></div>`;
}

// Portfolio page panel. escape must HTML-escape any value. Interactions stay inside the panel.
// currencyOptions lists the currencies an investor without holdings can plan in; preferredCurrency is shown first.
export function mountModelPlans(host, { holdings, riskBand, goals = [], escape: esc, money, contribution, currencyOptions = [], preferredCurrency }) {
  const held = [...new Set(holdings.filter(row => row.units > 0).map(row => row.currency))].sort();
  const fallback = [...new Set([preferredCurrency, ...currencyOptions].filter(code => currencyOptions.includes(code)))];
  const currencies = held.length ? held : contribution ? fallback : [];
  if (!currencies.length) { host.replaceChildren(); return; }
  const initial = Object.hasOwn(modelPlans, riskBand ?? '') ? riskBand : 'balanced';
  host.innerHTML = `<section class="investor-panel model-plans" aria-labelledby="modelPlansTitle">
    <div class="investor-panel-head"><div><span class="investor-kicker">DIVERSIFICATION</span><h2 id="modelPlansTitle">Model plans</h2></div></div>
    <p class="investor-panel-copy">${held.length ? 'Compare your holdings with a conservative, balanced or aggressive asset-class mix.' : 'You have no recorded holdings yet. Choose a conservative, balanced or aggressive asset-class mix and see how a first deposit could follow it.'}</p>
    <form class="planning-form model-plan-form" data-preserve="model-plans">
      <div class="planning-fields">
        <label>Plan<select name="plan">${Object.entries(modelPlans).map(([key, plan]) => `<option value="${key}"${key === initial ? ' selected' : ''}>${esc(plan.name)}</option>`).join('')}</select></label>
        <label>Currency<select name="currency">${currencies.map(code => `<option>${esc(code)}</option>`).join('')}</select></label>
      </div>
      ${contribution ? `<div class="planning-fields"><label>New money to invest (optional)<input name="contribution" type="number" min="0.01" max="1000000000000" step="0.01" placeholder="e.g. 50000"></label></div>` : ''}
      <label class="model-plan-ack" hidden><input type="checkbox" name="ack"> I understand this plan can fall further than my risk profile suggests.</label>
    </form>
    <p class="model-plan-why" data-plan-why></p>
    <p class="model-plan-fit" data-plan-fit role="status" aria-live="polite"></p>
    <div data-plan-gaps></div>
    <div data-plan-contribution></div>
    <p class="health-note">${esc(executionHandoff.message)}</p>
    <p class="health-disclaimer">${esc(planLimits)}</p>
  </section>`;
  const form = host.querySelector('.model-plan-form');
  const ack = host.querySelector('.model-plan-ack');
  const render = () => {
    const key = form.elements.plan.value;
    const plan = modelPlans[key];
    const fit = planSuitability(key, riskBand);
    host.querySelector('[data-plan-why]').textContent = `${plan.name}: ${Object.entries(plan.mix).map(([asset, share]) => `${assetLabels[asset]} ${share}%`).join(' · ')}. ${plan.why}`;
    const fitArea = host.querySelector('[data-plan-fit]');
    fitArea.textContent = fit.message;
    fitArea.dataset.status = fit.status;
    ack.hidden = !fit.requiresAcknowledgement;
    if (!fit.requiresAcknowledgement) form.elements.ack.checked = false;
    const gapsArea = host.querySelector('[data-plan-gaps]');
    const contributionArea = host.querySelector('[data-plan-contribution]');
    contributionArea.replaceChildren();
    if (fit.status === 'needs_profile' || (fit.requiresAcknowledgement && !form.elements.ack.checked)) { gapsArea.replaceChildren(); return; }
    if (contribution && form.elements.contribution.value !== '') {
      contributionArea.innerHTML = contribution({ planKey: key, currency: form.elements.currency.value, amount: form.elements.contribution.valueAsNumber, holdings, goals, escape: esc, money });
    }
    const gaps = planGaps(holdings, key, form.elements.currency.value);
    if (!gaps) {
      const hasRows = holdings.some(row => row.currency === form.elements.currency.value && row.units > 0);
      gapsArea.innerHTML = `<p class="health-note">${hasRows ? 'These holdings have no value to compare yet.' : `You have no ${esc(form.elements.currency.value)} holdings yet.${contribution ? ' Enter an amount above to see how a first deposit could follow this plan.' : ''}`}</p>`;
      return;
    }
    gapsArea.innerHTML = `<div class="investor-table-wrap"><table class="investor-table"><thead><tr>
      <th scope="col">Asset class</th><th scope="col">Now</th><th scope="col">Plan</th><th scope="col">Change to match the plan</th></tr></thead><tbody>
      ${gaps.lines.map(line => `<tr><th scope="row">${esc(line.label)}</th><td>${pct(line.currentPct)}</td><td>${line.targetPct}%</td>
        <td>${Math.abs(line.difference) < gaps.total * 0.005 ? 'In line' : `${line.difference > 0 ? 'Add' : 'Reduce by'} ${esc(money(Math.abs(line.difference), gaps.currency))}`}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="health-note">Based on ${esc(gaps.basis)} of your ${esc(gaps.currency)} holdings (${esc(money(gaps.total, gaps.currency))}).${gaps.unclassifiedPct > 0 ? ` ${pct(gaps.unclassifiedPct)} is in holdings without a recognised asset class.` : ''} Amounts ignore fees and taxes; adding new money instead of selling avoids realizing gains or losses.</p>`;
  };
  form.addEventListener('change', render);
  form.addEventListener('input', event => { if (event.target.name === 'contribution') render(); });
  render();
}
