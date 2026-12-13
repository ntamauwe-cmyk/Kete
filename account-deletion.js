// "Delete my account" panel for Account security.
export function mountAccountDeletion(page, { deleteAccount }) {
  const section = document.createElement('section');
  section.className = 'investor-panel account-delete';
  section.innerHTML = `<h2>Delete my account</h2>
    <p>This permanently deletes your Kete sign-in, profile, watchlists, portfolio records, goals, practice account and security history. It cannot be undone.</p>
    <p>Kete never holds your investment money. If you opened a MyStocks account through Kete, your shares and cash stay with MyStocks: close that account with MyStocks directly. Records the law requires us to keep, such as payment and broker notices, are kept without your name attached.</p>
    <p>If you have Kete Plus, cancel it first. If you deleted your account by mistake, you can create a new one with the same email.</p>
    <form data-account-delete>
      <label>Type DELETE to confirm<input name="confirm" autocomplete="off" spellcheck="false" required pattern="DELETE"></label>
      <button class="investor-danger" type="submit">Delete my account permanently</button>
    </form>
    <p class="account-delete-status" role="status" aria-live="polite"></p>`;
  page.append(section);
  const form = section.querySelector('[data-account-delete]');
  const status = section.querySelector('.account-delete-status');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.elements.confirm.value.trim() !== 'DELETE') {
      status.textContent = 'Type DELETE in capital letters to confirm.';
      return;
    }
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'Deleting your account…';
    try {
      await deleteAccount('DELETE');
    } catch (error) {
      status.textContent = error.message || 'Your account could not be deleted. Try again.';
      button.disabled = false;
    }
  });
  return section;
}
