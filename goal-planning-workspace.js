import { currencies, goalProgress, goalTypes, illustrateInflation, validateGoal } from './wealth-planning.js';

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const currencyOptions = currencies.map(code => `<option>${code}</option>`).join('');
const moneyFormat = currency => new Intl.NumberFormat('en', {
  style: 'currency', currency, currencyDisplay: 'code', minimumFractionDigits: 0, maximumFractionDigits: 2
});

export function goalPanel(signedIn) {
  return `<section class="investor-panel planning-goals" aria-labelledby="plan-goals-heading">
    <div class="planning-goal-header">
      <div><h2 id="plan-goals-heading">Wealth goals</h2>
        <p>Set a savings target and a date for retirement, a home, education, an emergency fund, or relocation.</p></div>
      ${signedIn ? '<button class="investor-primary" type="button" data-goal-action="add" disabled>Add a goal</button>' : ''}
    </div>
    ${signedIn ? `<p class="planning-goal-status" data-goal-status role="status"></p>
      <button class="investor-quiet" type="button" data-goal-action="retry" hidden>Try again</button>
      <div class="planning-goal-editor" data-goal-editor hidden>
        <h3 data-goal-editor-heading>Add a goal</h3>
        <form class="planning-form" data-goal-form>
          <fieldset>
            <div class="planning-fields">
              <label>Goal type<select name="kind" required>
                ${Object.entries(goalTypes).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}
              </select></label>
              <label>Goal name<input name="title" type="text" maxlength="80" required></label>
              <label>Currency<select name="currency">${currencyOptions}</select></label>
              <label>Target amount<input name="target_amount" type="number" min="0.01" max="1000000000000" step="0.01" required></label>
              <label>Already saved<input name="saved_amount" type="number" min="0" max="1000000000000" step="0.01" value="0" required></label>
              <label>Target date<input name="target_date" type="date" min="0001-01-01" max="9999-12-31" required></label>
            </div>
            <div class="planning-goal-actions">
              <button class="investor-primary" type="submit" data-goal-save>Save goal</button>
              <button class="investor-quiet" type="button" data-goal-action="cancel-edit">Cancel</button>
            </div>
          </fieldset>
        </form>
      </div>
      <div class="planning-goal-list" data-goal-list></div>
      <p class="planning-note">Monthly savings estimates divide the remaining target across the months left, including any partial month. They assume steady contributions and no interest or investment returns. You update savings progress yourself.</p>` :
      '<p>Sign in to save goals privately to your Kete account and track your progress.</p><a class="investor-primary" data-action="account" href="#signin">Sign in</a>'}
  </section>`;
}

function createGoalCard(goal, confirming) {
  const { remaining, months, monthlyAmount, percent, timing } = goalProgress(goal);
  const money = moneyFormat(goal.currency);
  const card = document.createElement('article');
  card.className = 'planning-goal';
  card.innerHTML = `<header class="planning-goal-header">
    <div><h3 data-goal-title></h3><p data-goal-type></p></div>
    <span class="planning-goal-percent" data-goal-percent></span>
  </header>
  <progress class="planning-goal-progress" max="100" aria-label="Savings progress"></progress>
  <p data-goal-saved></p>
  <dl class="planning-goal-metrics">
    <div><dt>Target date</dt><dd data-goal-date></dd></div>
    <div><dt>Time left</dt><dd data-goal-time></dd></div>
    <div><dt>Amount left</dt><dd data-goal-remaining></dd></div>
    <div><dt>Monthly savings needed</dt><dd data-goal-monthly></dd></div>
  </dl>
  ${confirming ? '<p data-goal-confirm-label>Delete this goal and its saved progress?</p>' : ''}
  <div class="planning-goal-actions">${confirming ?
    '<button class="investor-quiet" type="button" data-goal-action="confirm-delete">Delete goal</button><button class="investor-quiet" type="button" data-goal-action="cancel-delete">Keep goal</button>' :
    '<button class="investor-quiet" type="button" data-goal-action="edit">Edit goal</button><button class="investor-quiet" type="button" data-goal-action="remove">Delete</button>'}
  </div>`;

  card.querySelector('[data-goal-title]').textContent = goal.title;
  card.querySelector('[data-goal-type]').textContent = goalTypes[goal.kind];
  card.querySelector('[data-goal-percent]').textContent = `${percent}% saved`;
  const progress = card.querySelector('progress');
  progress.value = percent;
  progress.setAttribute('aria-label', `${goal.title} savings progress`);
  card.querySelector('[data-goal-saved]').textContent = `${money.format(goal.saved_amount)} saved of ${money.format(goal.target_amount)}`;
  card.querySelector('[data-goal-date]').textContent = dateFormat.format(new Date(goal.target_date + 'T00:00:00Z'));
  const timeLeft = timing === 'today' ? 'Due today' : timing === 'past' ? 'Target date passed' : `${months} ${months === 1 ? 'month' : 'months'}`;
  card.querySelector('[data-goal-time]').textContent = timeLeft;
  card.querySelector('[data-goal-remaining]').textContent = money.format(remaining);
  card.querySelector('[data-goal-monthly]').textContent = monthlyAmount === null ? 'Set a new target date' : money.format(monthlyAmount);

  for (const button of card.querySelectorAll('[data-goal-action]')) {
    button.dataset.goalId = goal.id;
    button.setAttribute('aria-label', `${button.textContent} · ${goal.title}`);
  }
  return card;
}

export function mountGoalPanel(view, { loadGoals, saveGoal, deleteGoal, preferredCurrency }) {
  const panel = view.querySelector('.planning-goals');
  const list = panel.querySelector('[data-goal-list]');
  const status = panel.querySelector('[data-goal-status]');
  const add = panel.querySelector('[data-goal-action="add"]');
  const retry = panel.querySelector('[data-goal-action="retry"]');
  const editor = panel.querySelector('[data-goal-editor]');
  const form = editor.querySelector('form');
  const fieldset = form.querySelector('fieldset');
  let goals = [];
  let editingId = null;
  let confirmingId = null;
  let ready = false;
  let busy = false;

  const updateControls = () => {
    const editorOpen = !editor.hidden;
    add.disabled = !ready || busy || editorOpen;
    retry.disabled = busy;
    fieldset.disabled = busy;
    for (const button of list.querySelectorAll('button')) button.disabled = busy || editorOpen;
  };

  const renderCards = () => {
    goals.sort((left, right) => left.target_date.localeCompare(right.target_date) || left.id.localeCompare(right.id));
    list.replaceChildren(...goals.map(goal => createGoalCard(goal, goal.id === confirmingId)));
    updateControls();
  };

  const focusAction = (id, action) => {
    const button = Array.from(list.querySelectorAll(`[data-goal-action="${action}"]`))
      .find(node => node.dataset.goalId === id);
    (button ?? add).focus();
  };

  const reload = async () => {
    busy = true;
    retry.hidden = true;
    status.textContent = 'Loading your goals…';
    updateControls();
    try {
      goals = await loadGoals();
      ready = true;
      status.textContent = goals.length ? '' : 'Add your first goal to see how much to save each month.';
      renderCards();
    } catch {
      status.textContent = 'Your goals could not be loaded.';
      retry.hidden = false;
    } finally {
      busy = false;
      updateControls();
    }
  };

  const openEditor = (goal = null) => {
    form.reset();
    editingId = goal?.id ?? null;
    editor.querySelector('[data-goal-editor-heading]').textContent = goal ? 'Edit goal' : 'Add a goal';
    form.elements.currency.value = currencies.includes(preferredCurrency) ? preferredCurrency : 'NGN';
    if (goal) {
      for (const key of ['kind', 'title', 'currency', 'target_amount', 'saved_amount', 'target_date']) {
        form.elements[key].value = goal[key];
      }
    }
    confirmingId = null;
    editor.hidden = false;
    status.textContent = '';
    renderCards();
    form.elements.title.focus();
  };

  panel.addEventListener('click', async event => {
    const button = event.target.closest('[data-goal-action]');
    if (!button || busy) return;
    const { goalAction: action, goalId: id } = button.dataset;
    if (action === 'retry') {
      await reload();
      (ready ? add : retry).focus();
    } else if (action === 'add') {
      openEditor();
    } else if (action === 'edit') {
      openEditor(goals.find(goal => goal.id === id));
    } else if (action === 'cancel-edit') {
      editor.hidden = true;
      status.textContent = goals.length ? '' : 'Add your first goal to see how much to save each month.';
      updateControls();
      focusAction(editingId, 'edit');
    } else if (action === 'remove' || action === 'cancel-delete') {
      confirmingId = action === 'remove' ? id : null;
      renderCards();
      focusAction(id, confirmingId ? 'cancel-delete' : 'remove');
    } else if (action === 'confirm-delete') {
      busy = true;
      status.textContent = 'Deleting your goal…';
      updateControls();
      try {
        await deleteGoal(id);
        goals = goals.filter(goal => goal.id !== id);
        confirmingId = null;
        status.textContent = 'Goal deleted.';
        renderCards();
      } catch {
        status.textContent = 'Your goal could not be deleted. Try again.';
      } finally {
        busy = false;
        updateControls();
        focusAction(confirmingId, 'confirm-delete');
      }
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || editor.hidden) return;
    let values;
    try { values = validateGoal(Object.fromEntries(new FormData(form))); }
    catch (error) { status.textContent = error.message; return; }

    let saved;
    busy = true;
    status.textContent = 'Saving your goal…';
    updateControls();
    try {
      saved = await saveGoal(values, editingId);
      goals = [...goals.filter(goal => goal.id !== saved.id), saved];
      editor.hidden = true;
      status.textContent = 'Goal saved.';
      renderCards();
    } catch {
      status.textContent = 'Your goal could not be saved. Try again.';
    } finally {
      busy = false;
      updateControls();
      if (editor.hidden) focusAction(saved.id, 'edit');
      else form.querySelector('[data-goal-save]').focus();
    }
  });

  void reload();
}

export const inflationPanel = `<section class="investor-panel planning-inflation" aria-labelledby="plan-inflation-heading">
  <h2 id="plan-inflation-heading">Inflation and purchasing power</h2>
  <p>See how price changes could affect what your money buys.</p>
  <form class="planning-form" data-inflation-form>
    <div class="planning-fields">
      <label>Currency<select name="currency">${currencyOptions}</select></label>
      <label>Amount today<input name="amount" type="number" min="0.01" max="1000000000000" step="0.01" value="100000" required></label>
      <label>Years<input name="years" type="number" min="1" max="50" value="5" required></label>
      <label>Assumed annual inflation (%)<input name="annualRate" type="number" min="-25" max="100" step="0.01" value="10" required></label>
    </div>
    <button class="investor-primary" type="submit">Calculate purchasing power</button>
  </form>
  <div data-inflation-result role="region" aria-label="Purchasing-power results" aria-live="polite"></div>
  <p class="planning-note">The default is an editable example. The calculation applies the same assumed inflation rate each year and assumes no interest or investment returns. Actual inflation varies.</p>
</section>`;

export function mountInflationPanel(view, preferredCurrency) {
  const form = view.querySelector('[data-inflation-form]');
  const result = view.querySelector('[data-inflation-result]');
  if (currencies.includes(preferredCurrency)) form.elements.currency.value = preferredCurrency;

  const render = () => {
    const { amount, years, annualRate, currency } = form.elements;
    try {
      const { purchasingPower, futureCost } = illustrateInflation({
        amount: amount.valueAsNumber, years: years.valueAsNumber, annualRate: annualRate.valueAsNumber
      });
      const money = moneyFormat(currency.value);
      result.innerHTML = `<dl class="planning-projection">
        <div><dt>Future buying power in today's money</dt><dd>${money.format(purchasingPower)}</dd></div>
        <div><dt>Future cost of the same goods</dt><dd>${money.format(futureCost)}</dd></div>
      </dl>`;
    } catch (error) { result.textContent = error.message; }
  };

  form.addEventListener('submit', event => {
    event.preventDefault();
    render();
  });
  form.addEventListener('input', () => { result.textContent = 'Calculate again to see the updated illustration.'; });
  render();
}
