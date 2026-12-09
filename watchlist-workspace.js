const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

export function mountWatchlistWorkspace(host, { load, createCollection, renameCollection, deleteCollection, updateItem, removeItem }) {
  host.innerHTML = `<section class="investor-page watchlist-workspace">
    <header class="investor-heading"><div><h1>Watchlists</h1>
      <p>Group saved investments and keep a note or review date for each one.</p></div>
      <div class="investor-heading-actions"><button class="investor-quiet" data-view="alerts">Price targets</button>
      <button class="investor-quiet" data-view="portfolio">Back to portfolio</button></div></header>
    <p data-watch-status role="status" aria-live="polite">Loading your watchlists…</p>
    <div data-watch-content></div>
  </section>`;
  const view = host.querySelector('.watchlist-workspace');
  const content = view.querySelector('[data-watch-content]');
  const status = view.querySelector('[data-watch-status]');
  let collections = [];
  let items = [];
  let selection = 'all';
  let busy = false;

  function render() {
    const activeList = collections.find(list => list.id === selection);
    const options = collections.map(list => `<option value="${esc(list.id)}">${esc(list.name)}</option>`).join('');
    const shown = items.filter(item => selection === 'all' || (item.collection_id || 'unfiled') === selection);
    const rows = shown.map(item => {
      const label = item.instrument_name || item.instrument_symbol || item.instrument_id;
      const subtitle = [item.instrument_symbol, item.instrument_exchange].filter(Boolean).join(' · ');
      const listName = collections.find(list => list.id === item.collection_id)?.name || 'Unfiled';
      return `<details class="watchlist-row"><summary><strong>${esc(label)}</strong>
        <span>${esc(subtitle)}${subtitle ? ' · ' : ''}${esc(listName)}${item.review_on ? ' · Review ' + esc(item.review_on) : ''}</span>
      </summary><form class="planning-form" data-watch-form="item" data-id="${esc(item.instrument_id)}">
        <div class="planning-fields">
          <label>List<select name="collection"><option value="">Unfiled</option>${options}</select></label>
          <label>Review date<input type="date" name="review" min="1900-01-01" max="2200-12-31" value="${esc(item.review_on)}"></label>
        </div>
        <label>Research note<textarea name="note" rows="2" maxlength="500">${esc(item.research_note)}</textarea></label>
        <div class="watchlist-actions"><button class="investor-primary" type="submit">Save changes</button>
          <button class="investor-quiet" type="button" data-watch-remove="${esc(item.instrument_id)}" aria-label="Remove ${esc(label)}">Remove</button>
        </div>
      </form></details>`;
    }).join('');
    content.innerHTML = `<div class="watchlist-layout">
      <section class="investor-panel">
        <form class="planning-form" data-watch-form="create">
          <label>New list name<input name="name" type="text" maxlength="60" required></label>
          <button class="investor-primary" type="submit">Create list</button>
        </form>
        <div class="watchlist-filter planning-form">
          <label>Show investments<select data-watch-filter>
            <option value="all">All saved investments</option><option value="unfiled">Unfiled</option>${options}
          </select></label>
        </div>
        ${activeList ? `<form class="planning-form" data-watch-form="rename" data-id="${esc(activeList.id)}">
          <label>List name<input name="name" value="${esc(activeList.name)}" maxlength="60" required></label>
          <button class="investor-quiet" type="submit">Rename list</button>
        </form><details class="watchlist-delete"><summary>Delete this list</summary>
          <p>Its saved investments, notes and review dates move to Unfiled.</p>
          <button class="investor-quiet" type="button" data-watch-delete>Delete list and keep investments</button>
        </details>` : ''}
      </section>
      <section class="investor-panel"><h2>Saved investments <span>(${shown.length})</span></h2>
        ${rows || '<p>Save a listing from Explore or move a saved investment to this list.</p>'}
        <button class="investor-quiet" data-view="explore">Explore investments</button>
      </section>
    </div>`;
    content.querySelector('[data-watch-filter]').value = selection;
    for (const [index, row] of Array.from(content.querySelectorAll('[data-watch-form="item"]')).entries()) {
      row.elements.collection.value = shown[index].collection_id || '';
    }
  }

  async function refresh() {
    const snapshot = await load();
    collections = snapshot.collections;
    items = snapshot.items;
    if (!['all', 'unfiled'].includes(selection) && !collections.some(list => list.id === selection)) selection = 'all';
    render();
  }

  async function mutate(control, save, success) {
    if (busy) return;
    busy = true;
    if (control) control.disabled = true;
    status.textContent = 'Saving…';
    try {
      await save();
      await refresh();
      status.textContent = success;
    } catch (error) { status.textContent = error.message || 'Your watchlist could not be updated.'; }
    finally {
      busy = false;
      if (control) control.disabled = false;
    }
  }

  content.addEventListener('change', event => {
    if (event.target.matches('[data-watch-filter]')) {
      selection = event.target.value;
      render();
      content.querySelector('[data-watch-filter]').focus();
    }
  });
  content.addEventListener('submit', event => {
    const form = event.target;
    const action = form.dataset.watchForm;
    if (!action) return;
    event.preventDefault();
    const fields = new FormData(form);
    const name = String(fields.get('name') || '').trim();
    if ((action === 'create' || action === 'rename') && !name) {
      status.textContent = 'Enter a name for the watchlist.';
      return;
    }
    const button = event.submitter || form.querySelector('button[type="submit"]');
    if (action === 'create') mutate(button, async () => { selection = (await createCollection(name)).id; }, 'Watchlist created.');
    if (action === 'rename') mutate(button, () => renameCollection(form.dataset.id, name), 'Watchlist renamed.');
    if (action === 'item') mutate(button, () => updateItem(form.dataset.id, {
      collection_id: fields.get('collection') || null,
      research_note: String(fields.get('note') || '').trim() || null,
      review_on: fields.get('review') || null
    }), 'Saved investment updated.');
  });
  content.addEventListener('click', event => {
    const remove = event.target.closest('[data-watch-remove]');
    const removeList = event.target.closest('[data-watch-delete]');
    if (remove) mutate(remove, () => removeItem(remove.dataset.watchRemove), 'Investment removed from your watchlists.');
    if (removeList) mutate(removeList, () => deleteCollection(selection), 'Watchlist deleted. Its investments are now Unfiled.');
  });
  refresh().then(() => { status.textContent = ''; }).catch(() => {
    status.textContent = 'Watchlists could not be loaded. Reopen this page to try again.';
  });
}
