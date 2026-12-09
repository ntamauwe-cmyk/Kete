export function mountPasskeyWorkspace(host, { list, register, remove, escape }) {
  host.innerHTML = `<section class="investor-page">
    <header class="investor-heading">
      <div><span class="investor-kicker">YOUR KETE ACCOUNT</span><h1>Account security</h1></div>
      <button class="investor-quiet" type="button" data-view="portfolio">Back to portfolio</button>
    </header>
    <section class="investor-panel verification-panel" aria-label="Passkeys">
      <h2>Passkeys</h2>
      <p>Sign in with your device or password manager. Your password and email recovery remain available.</p>
      <button class="investor-primary investor-small" type="button" data-add-passkey>Add passkey</button>
      <p class="verification-status" role="status">Loading your passkeys…</p>
      <ul class="passkey-list"></ul>
      <div class="passkey-confirmation" hidden>
        <p>The selected passkey will no longer sign in to this account.</p>
        <button class="investor-quiet" type="button" data-remove-passkey>Remove this passkey</button>
        <button class="investor-quiet" type="button" data-cancel-passkey>Cancel</button>
      </div>
    </section>
  </section>`;
  const panel = host.querySelector('.verification-panel');
  const status = panel.querySelector('[role="status"]');
  const keys = panel.querySelector('.passkey-list');
  const add = panel.querySelector('[data-add-passkey]');
  const confirmation = panel.querySelector('.passkey-confirmation');
  const confirm = confirmation.querySelector('[data-remove-passkey]');
  const cancel = confirmation.querySelector('[data-cancel-passkey]');
  let busy = false;
  let selected;

  async function update(action, success, failure) {
    if (busy) return;
    busy = true;
    add.disabled = true;
    confirm.disabled = true;
    try {
      if (action) {
        await action();
        confirmation.hidden = true;
        selected = null;
      }
      const passkeys = await list();
      keys.innerHTML = passkeys.map(({ id, friendly_name }) => `<li>
        <strong>${escape(friendly_name || 'Passkey')}</strong>
        <button class="investor-quiet" type="button" data-passkey-id="${escape(id)}"
          aria-label="Remove ${escape(friendly_name || 'passkey')}">Remove</button>
      </li>`).join('');
      status.textContent = success || (passkeys.length ? '' : 'No passkeys registered.');
    } catch {
      status.textContent = failure;
    } finally {
      busy = false;
      add.disabled = false;
      confirm.disabled = false;
    }
  }

  add.addEventListener('click', () => update(register, 'Passkey added.', 'The passkey could not be confirmed. Reopen Account security to check before retrying.'));
  keys.addEventListener('click', event => {
    const button = event.target.closest('[data-passkey-id]');
    if (!button || busy) return;
    selected = button.dataset.passkeyId;
    confirmation.hidden = false;
    confirm.focus();
  });
  cancel.addEventListener('click', () => {
    confirmation.hidden = true;
    selected = null;
  });
  confirm.addEventListener('click', () => {
    if (selected) update(() => remove(selected), 'Passkey removed.', 'Check the passkey list before trying to remove it again.');
  });
  return update(null, '', 'Your passkeys could not be loaded. Reopen Account security to try again.');
}
