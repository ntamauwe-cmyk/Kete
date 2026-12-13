// Adds a Show/Hide button to every password field, including fields rendered later.
export function addPasswordToggle(input) {
  if (input.dataset.passwordToggle) return;
  input.dataset.passwordToggle = 'on';
  const wrap = document.createElement('span');
  wrap.className = 'password-field';
  input.replaceWith(wrap);
  wrap.append(input);
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'password-toggle';
  button.textContent = 'Show';
  button.setAttribute('aria-label', 'Show password');
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Hide' : 'Show';
    button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    button.setAttribute('aria-pressed', String(show));
    input.focus();
  });
  wrap.append(button);
}

export function watchPasswordFields(root = document.body) {
  const scan = node => node.querySelectorAll?.('input[type="password"]').forEach(addPasswordToggle);
  scan(root);
  new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(scan))).observe(root, { childList: true, subtree: true });
}
