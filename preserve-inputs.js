// The portfolio page is rebuilt when prices arrive or a save finishes. These helpers carry what the investor was in
// the middle of across a rebuild: values typed into forms marked data-preserve (only once edited), the focused
// field, open <details> sections and a statement that was on screen. Saved state still comes from the new render
// for forms the investor has not touched.
export function trackEdits(root) {
  const mark = event => {
    const form = event.target.closest?.('form[data-preserve]');
    if (form) form.dataset.edited = '1';
  };
  root.addEventListener('input', mark);
  root.addEventListener('change', mark);
}

export function captureInputs(root) {
  const forms = [...root.querySelectorAll('form[data-preserve]')].filter(form => form.dataset.edited === '1').map(form => ({
    key: form.dataset.preserve,
    values: [...form.elements].filter(field => field.name && !field.disabled).map(field => [field.name, field.type === 'checkbox' ? field.checked : field.value])
  }));
  const active = root.ownerDocument.activeElement;
  const focusForm = active?.form?.dataset?.preserve;
  let selection = null;
  try { selection = active && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null; } catch { selection = null; }
  return {
    forms,
    focus: focusForm && active.name ? { form: focusForm, name: active.name, selection } : null,
    open: [...root.querySelectorAll('details[data-preserve][open]')].map(node => node.dataset.preserve),
    shown: [...root.querySelectorAll('[data-preserve-shown]')].filter(node => node.childElementCount > 0).map(node => node.dataset.preserveShown)
  };
}

// After the new markup is mounted. onShown(key) re-creates on-screen output such as a statement.
export function restoreInputs(root, snapshot, { onShown = () => {} } = {}) {
  for (const { key, values } of snapshot.forms) {
    const form = root.querySelector(`form[data-preserve="${CSS.escape(key)}"]`);
    if (!form) continue;
    for (const [name, value] of values) {
      const field = form.elements[name];
      if (!field || field.disabled || field instanceof RadioNodeList) continue;
      if (field.type === 'checkbox') field.checked = value; else field.value = value;
    }
    form.dataset.edited = '1';
    // Let the form's own listeners recompute what depends on these values.
    form.dispatchEvent(new Event('change', { bubbles: true }));
  }
  for (const key of snapshot.open) {
    const node = root.querySelector(`details[data-preserve="${CSS.escape(key)}"]`);
    if (node) node.open = true;
  }
  for (const key of snapshot.shown) onShown(key);
  if (snapshot.focus) {
    const form = root.querySelector(`form[data-preserve="${CSS.escape(snapshot.focus.form)}"]`);
    const field = form?.elements[snapshot.focus.name];
    if (field?.focus) {
      field.focus({ preventScroll: true });
      if (snapshot.focus.selection) { try { field.setSelectionRange(...snapshot.focus.selection); } catch { /* not a text field */ } }
    }
  }
}
