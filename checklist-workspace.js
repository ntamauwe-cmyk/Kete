import { remainingMarkup } from './remaining-work.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

const statusLabels = {
  0: 'Not started',
  25: 'Foundation in place',
  50: 'Implementation ready for wider testing',
  75: 'Final check pending',
  100: 'Verified'
};

export function mountChecklistWorkspace(host, { loadChecklist }) {
  host.innerHTML = `<section class="investor-page checklist-workspace">
    <header class="investor-heading"><div><h1>Product checklist</h1>
      <p>Every item in the original Kete checklist, with its current stage and next verification step.</p></div>
      <button class="investor-quiet" data-view="providers">Back to providers</button></header>
    <p data-checklist-status role="status">Loading the checklist…</p>
    <div data-checklist-body></div>
  </section>`;
  const view = host.querySelector('.checklist-workspace');
  const status = view.querySelector('[data-checklist-status]');
  const body = view.querySelector('[data-checklist-body]');

  loadChecklist().then(({ groups, summary }) => {
    if (!view.isConnected) return;
    status.textContent = '';
    body.innerHTML = `<div class="checklist-overall">
      <div><strong>${summary.percent}%</strong><span>Average progress across all ${summary.items} items</span></div>
      <div><strong>${summary.checked} of ${summary.items}</strong><span>Verified at 100%</span></div>
      <p>Progress is based on five stages. 0% awaiting work, 25% foundation, 50% implementation,
        75% final check pending, 100% verified in the required environment.</p>
    </div>
    ${remainingMarkup(groups, { escape: esc })}
    <div class="checklist-controls planning-form">
      <label>Search items<input type="search" data-checklist-search placeholder="For example, limit order"></label>
      <label>Section<select data-checklist-group><option value="">All sections</option>
        ${groups.map(group => `<option value="${esc(group.id)}">${esc(group.name)}</option>`).join('')}
      </select></label>
      <label>Show<select data-checklist-status-filter><option value="">All stages</option>
        <option value="open">In progress or pending</option><option value="verified">Verified</option>
        <option value="input">Needs your input (${summary.awaitingInput})</option></select></label>
    </div>
    <p data-checklist-count role="status"></p><div data-checklist-groups></div>`;
    const search = body.querySelector('[data-checklist-search]');
    const section = body.querySelector('[data-checklist-group]');
    const stage = body.querySelector('[data-checklist-status-filter]');
    const results = body.querySelector('[data-checklist-groups]');
    const count = body.querySelector('[data-checklist-count]');
    function render() {
      const query = search.value.trim().toLowerCase();
      let visible = 0;
      results.innerHTML = groups.filter(group => !section.value || section.value === group.id).map(group => {
        const items = group.items.filter(item =>
          (!stage.value || (stage.value === 'input' ? item.ownerAction : (stage.value === 'verified') === (item.percent === 100))) &&
          (!query || [item.name, item.next, item.ownerAction, group.name].some(value => value?.toLowerCase().includes(query)))
        );
        if (!items.length) return '';
        visible += items.length;
        return `<section class="checklist-group" aria-labelledby="checklist-${esc(group.id)}">
          <h2 id="checklist-${esc(group.id)}">${esc(group.name)}</h2>
          <ul>${items.map(item => `<li class="checklist-item${item.nested ? ' checklist-nested' : ''}">
            <h3>${esc(item.name)}</h3>
            <div class="checklist-progress"><strong>${item.percent}%</strong>
              <progress value="${item.percent}" max="100" aria-label="${esc(item.name)} completion"></progress>
              <span>${statusLabels[item.percent]}</span>
            </div>
            <div class="checklist-details">
              ${item.ownerAction ? `<p class="checklist-owner-action"><span>Needs your input</span>${esc(item.ownerAction)}</p>` : ''}
              <p><span>${item.percent === 100 ? 'Verification' : 'Next step'}</span>${esc(item.next)}</p>
            </div>
          </li>`).join('')}</ul></section>`;
      }).join('');
      count.textContent = visible ? `Showing ${visible} of ${summary.items} items` : 'No checklist items match these filters.';
    }
    search.addEventListener('input', render);
    section.addEventListener('change', render);
    stage.addEventListener('change', render);
    render();
  }).catch(error => {
    status.textContent = error.message || 'The checklist could not be loaded.';
  });
}
