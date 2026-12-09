export function mountVerificationWorkspace(host, { loadRequest, submitRequest }) {
  host.innerHTML = `<section class="investor-page">
    <header class="investor-heading">
      <div><span class="investor-kicker">YOUR KETE ACCOUNT</span><h1>Identity verification</h1></div>
      <button class="investor-quiet" type="button" data-view="portfolio">Back to portfolio</button>
    </header>
    <section class="investor-panel verification-panel" aria-label="Verification status">
      <h2>Brokerage onboarding</h2>
      <p class="verification-status" role="status">Checking your verification request…</p>
      <p>Save a private request for identity verification. Document checks begin after Kete’s verification service is available. This form only saves your request.</p>
      <form hidden>
        <button class="investor-primary investor-small" type="submit">Request verification</button>
      </form>
      <button class="investor-quiet" type="button" data-verification-retry hidden>Try again</button>
      <p class="investor-message" role="alert" hidden></p>
    </section>
  </section>`;
  const panel = host.querySelector('.verification-panel');
  const status = panel.querySelector('[role="status"]');
  const form = panel.querySelector('form');
  const submit = form.querySelector('button');
  const retry = panel.querySelector('[data-verification-retry]');
  const alert = panel.querySelector('[role="alert"]');

  function showRequest(request) {
    if (!request) {
      status.textContent = 'No request saved';
      form.hidden = false;
      return;
    }
    const date = new Date(request.requested_at).toLocaleDateString(undefined, { dateStyle: 'medium' });
    status.textContent = `Request saved ${date}. Identity checks are pending.`;
    form.hidden = true;
  }

  async function load() {
    retry.hidden = true;
    status.textContent = 'Checking your verification request…';
    try {
      showRequest(await loadRequest());
    } catch {
      status.textContent = 'Your verification status could not be loaded.';
      retry.hidden = false;
    }
  }

  retry.addEventListener('click', load);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled || form.hidden) return;
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    alert.hidden = true;
    try {
      showRequest(await submitRequest());
    } catch {
      alert.textContent = 'Your request could not be confirmed. Try again to check or save it.';
      alert.hidden = false;
    } finally {
      submit.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });

  return load();
}
