// "What should I put new money into?" (checklist 3.1) at asset-class level only. New money is split toward the
// chosen model plan without selling anything, and saved goals in the same currency add horizon context.
// Kete does not collect age; goal target dates stand in for the investor's time horizon.
import { assetLabels, modelPlans, planGaps } from './model-allocations.js';
import { goalProgress, goalTypes } from './wealth-planning.js';

export const contributionLimits = 'This shows how new money could be spread across asset classes to move toward the selected model plan. It is general guidance, not personal advice, and does not name investments. Product availability, tax and investor protection differ by country; check them with your provider.';

// Split `amount` across underweight asset classes so that, after investing it, the mix moves as close to the plan as
// possible without selling. Each class receives a share of the amount in proportion to its shortfall.
export function splitContribution(holdings, planKey, currency, amount) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new RangeError('Enter a positive amount to invest.');
  const plan = modelPlans[planKey];
  if (!plan) throw new RangeError('Unknown plan.');
  const gaps = planGaps(holdings, planKey, currency);
  const total = gaps?.total ?? 0;
  const current = Object.fromEntries(Object.keys(plan.mix).map(asset => [asset, 0]));
  if (gaps) for (const line of gaps.lines) current[line.asset] = (line.currentPct / 100) * total;
  const after = total + amount;
  const needs = Object.entries(plan.mix).map(([asset, pct]) => [asset, Math.max(0, (pct / 100) * after - current[asset])]);
  const needed = needs.reduce((sum, [, need]) => sum + need, 0);
  const lines = needs.map(([asset, need]) => {
    const share = needed > 0 ? (need / needed) * amount : (plan.mix[asset] / 100) * amount;
    return { asset, label: assetLabels[asset], amount: Math.round(share * 100) / 100,
      afterPct: (((current[asset] + share) / after) * 100) };
  });
  // Put any rounding difference on the largest line so the split adds up exactly.
  const drift = Math.round((amount - lines.reduce((sum, line) => sum + line.amount, 0)) * 100) / 100;
  if (drift) lines.reduce((top, line) => (line.amount > top.amount ? line : top), lines[0]).amount += drift;
  return { currency, basis: gaps?.basis ?? 'no current holdings', amount, lines };
}

// Neutral horizon notes from the investor's own goals in this currency.
export function goalContext(goals, currency, today) {
  const notes = [];
  const relevant = (goals || []).filter(goal => goal.currency === currency);
  for (const goal of relevant) {
    const progress = goalProgress(goal, today);
    if (progress.remaining <= 0 || progress.timing !== 'upcoming') continue;
    if (goal.kind === 'emergency') {
      notes.push({ kind: 'emergency', text: `Your emergency fund “${goal.title}” is ${progress.percent}% funded. Many investors finish an emergency fund, usually held as cash or bills, before adding to growth investments.` });
    } else if (progress.months <= 24) {
      notes.push({ kind: 'short_horizon', text: `“${goal.title}” (${goalTypes[goal.kind]}) is due in ${progress.months} month${progress.months === 1 ? '' : 's'}. Money needed within about two years is usually kept in cash, Treasury bills or short-dated bonds, because share prices can fall just before you need it.` });
    }
  }
  return notes;
}

// Markup for the plans panel. escape must HTML-escape any value.
export function contributionMarkup({ planKey, currency, amount, holdings, goals, escape: esc, money, today }) {
  let split;
  try { split = splitContribution(holdings, planKey, currency, amount); }
  catch (error) { return `<p class="health-note">${esc(error.message)}</p>`; }
  const notes = goalContext(goals, currency, today);
  return `<h3 class="contribution-title">Where ${esc(money(amount, currency))} could go</h3>
    <div class="investor-table-wrap"><table class="investor-table"><thead><tr><th scope="col">Asset class</th><th scope="col">Amount</th><th scope="col">Share after investing</th></tr></thead><tbody>
    ${split.lines.filter(line => line.amount > 0).map(line => `<tr><th scope="row">${esc(line.label)}</th><td>${esc(money(line.amount, currency))}</td><td>${line.afterPct.toFixed(1)}%</td></tr>`).join('')}
    </tbody></table></div>
    ${notes.map(note => `<p class="contribution-note">${esc(note.text)}</p>`).join('')}
    <p class="health-disclaimer">${esc(contributionLimits)} Nothing is sold, and amounts are before fees.</p>`;
}
