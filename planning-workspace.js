import { projectScenario } from './scenario-projection.js';
import { goalPanel, inflationPanel, mountGoalPanel, mountInflationPanel } from './goal-planning-workspace.js';
import { currencies } from './wealth-planning.js';

const questions = [
  ['horizon', 'When will you need most of the money?', ['Within 2 years', 'In 2 to 5 years', 'In more than 5 years']],
  ['liquidity', 'How likely are you to need this money unexpectedly?', ['Likely', 'Possible', 'Unlikely']],
  ['reserves', 'How many months of essential expenses do you have in cash reserves?', ['Less than one month', 'One to three months', 'More than three months']],
  ['experience', 'How much investing experience do you have?', ['None', 'Some experience', 'Several years']],
  ['volatility', 'What would you do if an investment fell 20%?', ['Sell most of it', 'Review my goals and holdings', 'Stay invested if my reasons still hold']]
];
const profiles = {
  conservative: ['Conservative', 'Your answers favor stability and access to cash.'],
  balanced: ['Balanced', 'Your answers indicate room for some market swings alongside a need for stability.'],
  growth: ['Growth', 'Your answers indicate a longer horizon and greater tolerance for market swings.']
};
const numericFields = ['starting', 'monthly', 'years', 'annualRate'];

function displayProfile(row) {
  const profile = Object.hasOwn(profiles, row?.risk_band ?? '') ? profiles[row.risk_band] : null;
  return profile ? profile[0] + ' · ' + profile[1] : 'Your risk profile will appear here after you submit.';
}

export function mountPlanningWorkspace(host, options) {
  const { signedIn, loadRiskProfile, submitRiskProfile, preferredCurrency } = options;
  host.innerHTML = `<section class="investor-page planning-workspace">
    <header class="investor-heading"><div><h1>Plan your finances</h1>
      <p>Set savings goals, understand your risk preferences, and explore how contributions and inflation could affect your money.</p></div></header>
    <div class="planning-grid">
      ${goalPanel(signedIn)}
      <section class="investor-panel">
        <h2>Risk questionnaire</h2>
        ${signedIn ? `<p>Your answers describe how much risk you can take and how you feel about market swings.</p>
        <p class="planning-result" data-risk-result role="status" aria-live="polite">Loading your risk profile…</p>
        <form class="planning-form" data-risk-form><fieldset disabled>
          ${questions.map(([key, label, options]) => `<label>${label}<select required name="${key}">
            <option value="">Choose an answer</option>
            ${options.map((answer, index) => `<option value="${index}">${answer}</option>`).join('')}
          </select></label>`).join('')}
          <button class="investor-primary" type="submit">Save risk profile</button>
        </fieldset></form>` :
        '<p>Sign in to save your risk profile and return to it later.</p><a class="investor-primary" data-action="account" href="#signin">Sign in</a>'}
      </section>
      <section class="investor-panel">
        <h2>Scenario simulator</h2>
        <form class="planning-form" data-scenario-form>
          <div class="planning-fields">
            <label>Currency<select name="currency">${currencies.map(code => `<option>${code}</option>`).join('')}</select></label>
            <label>Starting amount<input name="starting" type="number" min="0" max="1000000000000" step="0.01" required value="0"></label>
            <label>Monthly contribution<input name="monthly" type="number" min="0" max="1000000000000" step="0.01" required value="50000"></label>
            <label>Years<input name="years" type="number" min="1" max="50" required value="15"></label>
            <label>Assumed annual return (%)<input name="annualRate" type="number" min="-50" max="50" step="0.01" required value="0"></label>
          </div>
          <button class="investor-primary" type="submit">Calculate</button>
        </form>
        <div data-scenario-result role="region" aria-label="Projection results" aria-live="polite"></div>
        <p class="planning-note">This illustration compounds monthly and adds contributions at month end. Taxes, fees and inflation are excluded.</p>
      </section>
      ${inflationPanel}
    </div>
  </section>`;
  const view = host.querySelector('.planning-workspace');
  mountInflationPanel(view, preferredCurrency);
  const scenarioForm = view.querySelector('[data-scenario-form]');
  const scenarioResult = view.querySelector('[data-scenario-result]');
  const renderScenario = () => {
    const inputs = new FormData(scenarioForm);
    const values = Object.fromEntries(numericFields.map(key => [key, inputs.get(key) === '' ? NaN : Number(inputs.get(key))]));
    try {
      const { value, contributed, growth, timeline } = projectScenario(values);
      const code = inputs.get('currency');
      const format = new Intl.NumberFormat('en', {
        style: 'currency', currency: currencies.includes(code) ? code : 'NGN', minimumFractionDigits: 0, maximumFractionDigits: 2
      });
      const rows = timeline.map(row => `<tr><th scope="row">${row.year}</th>
        <td>${format.format(row.contributed)}</td><td>${format.format(row.value)}</td></tr>`).join('');
      scenarioResult.innerHTML = `<dl class="planning-projection">
        <div><dt>Projected value</dt><dd>${format.format(value)}</dd></div>
        <div><dt>Total contributed</dt><dd>${format.format(contributed)}</dd></div>
        <div><dt>Projected gain or loss</dt><dd class="${growth < 0 ? 'negative' : 'positive'}">${format.format(growth)}</dd></div>
        </dl><details class="planning-timeline"><summary>See each year</summary>
        <div class="investor-table-wrap"><table class="investor-table"><thead><tr>
        <th scope="col">Year</th><th scope="col">Contributed</th><th scope="col">Projected value</th>
        </tr></thead><tbody>${rows}</tbody></table></div></details>`;
    } catch (error) { scenarioResult.textContent = error.message; }
  };
  scenarioForm.addEventListener('submit', event => {
    event.preventDefault();
    renderScenario();
  });
  scenarioForm.addEventListener('input', () => {
    // Keep an old projection from looking like a result for an edited scenario.
    scenarioResult.textContent = 'Select Calculate to update the projection.';
  });
  renderScenario();

  if (!signedIn) return;
  mountGoalPanel(view, options);
  const form = view.querySelector('[data-risk-form]');
  const state = view.querySelector('[data-risk-result]');
  const fieldset = form.querySelector('fieldset');
  const button = form.querySelector('button[type="submit"]');

  loadRiskProfile().then(row => {
    if (row) {
      for (const [key] of questions) form.elements[key].value = String(row[key]);
    }
    state.textContent = displayProfile(row);
  }).catch(() => {
    state.textContent = 'Your saved profile could not be loaded. You can submit a fresh assessment.';
  }).finally(() => { fieldset.disabled = false; });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const inputs = new FormData(form);
    const answers = Object.fromEntries(questions.map(([key]) => [key, Number(inputs.get(key))]));
    button.disabled = true;
    state.textContent = 'Saving your risk profile…';
    try {
      const result = await submitRiskProfile(answers);
      state.textContent = displayProfile(result);
    } catch {
      state.textContent = 'Your answers could not be saved. Try again.';
    } finally { button.disabled = false; }
  });
}
