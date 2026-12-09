const codeInput = '<label>Authenticator code<input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>';

export function mountAuthenticatorChallenge(host, { factors, confirm, cancel }) {
  host.innerHTML = `<section class="investor-page"><header class="investor-heading">
    <div><h1>Verify your sign-in</h1><p>Enter the six-digit code from your authenticator app.</p></div>
    </header><section class="investor-panel verification-panel">
      <form class="planning-form"><label>Authenticator<select name="factor" required></select></label>${codeInput}
        <button class="investor-primary" type="submit">Verify sign-in</button>
        <button class="investor-quiet" type="button">Sign out</button>
      </form><p role="status" aria-live="polite"></p>
    </section></section>`;
  const form = host.querySelector('form');
  factors.forEach((factor, index) => {
    form.elements.factor.add(new Option(factor.friendly_name || `Authenticator ${index + 1}`, factor.id));
  });
  const verify = form.querySelector('[type="submit"]');
  const signOut = form.querySelector('[type="button"]');
  const status = host.querySelector('[role="status"]');
  signOut.addEventListener('click', cancel);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (verify.disabled) return;
    verify.disabled = signOut.disabled = true;
    status.textContent = 'Verifying your sign-in…';
    try {
      await confirm(form.elements.factor.value, form.elements.code.value);
    } catch {
      status.textContent = 'Verification could not be completed. Check the current code and try again.';
      form.elements.code.select();
    } finally {
      verify.disabled = signOut.disabled = false;
    }
  });
}

export function mountAuthenticatorSettings(host, { list, enroll, verify, remove }) {
  const panel = document.createElement('section');
  panel.className = 'investor-panel verification-panel';
  panel.innerHTML = `<h2>Two-factor authentication</h2>
    <p>Use an authenticator app to verify each new sign-in. You can add a second device as a backup.</p>
    <p role="status" aria-live="polite">Loading your authenticator settings…</p>
    <div data-authenticator-devices></div>
    <button class="investor-primary" type="button" data-authenticator-add>Add authenticator</button>
    <div data-authenticator-setup></div>`;
  host.append(panel);
  const status = panel.querySelector('[role="status"]');
  const devices = panel.querySelector('[data-authenticator-devices]');
  const add = panel.querySelector('[data-authenticator-add]');
  const setup = panel.querySelector('[data-authenticator-setup]');
  let busy = false;
  let pendingId;

  async function refresh() {
    const factors = await list();
    devices.replaceChildren();
    for (const [index, factor] of factors.entries()) {
      const details = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = factor.friendly_name || `Authenticator ${index + 1}`;
      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'investor-quiet';
      removeButton.textContent = 'Remove authenticator';
      removeButton.addEventListener('click', () => {
        if (!window.confirm('Remove this authenticator from your account?')) return;
        void run(async () => {
          await remove(factor.id);
          await refresh();
        }, 'Authenticator removed.');
      });
      details.append(title, removeButton);
      devices.append(details);
    }
  }

  async function run(action, message) {
    if (busy) return;
    busy = true;
    add.disabled = true;
    status.textContent = 'Updating two-factor settings…';
    try {
      await action();
      status.textContent = message;
    } catch (error) {
      status.textContent = error.message || 'The authenticator settings could not be updated.';
    } finally {
      busy = false;
      add.disabled = Boolean(pendingId);
    }
  }

  add.addEventListener('click', () => void run(async () => {
    const factor = await enroll();
    pendingId = factor.id;
    setup.innerHTML = `<p>Scan this code in your authenticator app, then enter the six-digit code.</p>
      <img width="180" height="180" alt="Authenticator setup QR code">
      <form class="planning-form">${codeInput}
        <button class="investor-primary" type="submit">Enable authenticator</button>
        <button class="investor-quiet" type="button">Cancel setup</button>
      </form>`;
    const qr = factor.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, '');
    setup.querySelector('img').src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qr);
    setup.querySelector('button[type="button"]').addEventListener('click', () => void run(async () => {
      await remove(pendingId);
      pendingId = null;
      setup.replaceChildren();
    }, 'Setup canceled.'));
    setup.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      void run(async () => {
        await verify(pendingId, event.target.elements.code.value);
        pendingId = null;
        setup.replaceChildren();
        await refresh();
      }, 'Two-factor authentication is enabled.');
    });
  }, 'Enter the code from your authenticator app.'));

  void run(refresh, '');
}
