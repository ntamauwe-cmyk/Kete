// "What's left" summary for the Preview checklist page. The owner's to-do list is kept by hand at the end of each
// working session; the three groups below are worked out from the checklist itself, so they never go stale.
export const ownerTodos = Object.freeze({
  updated: '11 December 2026',
  items: [
    { title: 'Switch on MyStocks updates (after sandbox keys open)', detail: 'The broker updates table is in place. When MyStocks lets you manage keys: make a random secret of 32+ characters, add it and the Supabase service-role key in Vercel as described in BROKER_GO_LIVE.md, and register the Kete update address with MyStocks using the same secret.', checklist: '1.F, 1.J' },
    { title: 'Verify your newest Chrome sign-in', detail: 'The sign-in at 22:50 UTC registered a new, unverified browser. Open the latest Kete verification email in that same Chrome window. In Account security, remove the older unverified Chrome entries you no longer use.', checklist: '1.I.2' },
    { title: 'Run the authenticator test with a separate test account', detail: 'The database change is applied. Switch the authenticator setting on for Preview only and redeploy. Then follow MFA_ROLLOUT.md with a test account, not your own: enrol, sign in with the code, try a wrong code, then recover.', checklist: '1.I.1' },
    { title: 'Staff the support mailbox', detail: 'Decide who answers accounts@ketecapital.com and the response time Kete promises, then send a test message to it from another address.', checklist: '1.L.2' },
    { title: 'Choose the identity-check provider', detail: 'Ask Prembly, Smile ID, Youverify and Dojah for quotes on BVN, NIN, face/liveness and AML screening. Check whether failed lookups are charged and that MyStocks accepts the provider.', checklist: '1.A.2–1.A.6' },
    { title: 'MyStocks partner application: wait for review', detail: 'Applied on 11 December 2026 as accounts@ketecapital.com (Hosted API); Hosted Live is pending, expected in 1–2 business days. Sandbox key management is locked during review, so keep the existing Vercel key. Once it opens, create an sk_sandbox_ key named Kete Vercel Preview and replace the Preview sandbox key in Vercel. Ask about the markup on the 0.75% broker fee, minimums and public display rights.', checklist: '1.C, 1.F, 1.J' },
    { title: 'Test passkeys on www.ketecapital.com', detail: 'In Chrome: Account security → add a passkey, sign out, sign in with the passkey, cancel a prompt once, then remove the passkey.', checklist: '1.A.8' },
    { title: 'Name a second administrator', detail: 'Fraud reviews need a different person from the one whose activity is reviewed. Give a real colleague an admin account.', checklist: '1.I.4' },
    { title: 'Turn on leaked-password protection', detail: 'Supabase → Authentication → Attack protection (or Policies): enable the check against known leaked passwords.', checklist: '1.I' },
    { title: 'Set the security-log retention period', detail: 'Decide how long sign-in and security records are kept, for example 24 months, so it can be enforced and written into the privacy notice.', checklist: '1.I.6' },
    { title: 'Book a compliance review', detail: 'A compliance adviser should approve the wording and scope of model plans, review prompts and coaching before they are called advice.', checklist: '3.1, 3.3, 3.6, 4.1' }
  ]
});

export const claudeNext = Object.freeze([
  'Connect the investor screens to the new MyStocks broker connection (open account, quote, order, cancel), then the identity-check provider once you choose one. The broker side already needs only keys and a switch.',
  'Passkey and authenticator acceptance on the live domain, recorded as evidence as you complete the steps above.',
  'Remaining in-app work that needs no provider: dated market-event coaching (4.4) once market data is approved, and statement pagination checks for printing (1.K.5).'
]);

const waitingPattern = /\b(provider|licen[cs]|broker|approv|entitled|feed|partner|live|mystocks|alpaca|paystack|flutterwave|regulat|compliance|staffed|order routes|identity verification|moderation|custodian)/i;

// groups: output of readChecklist(). Returns open items sorted into who has to act next.
export function sortRemaining(groups) {
  const buckets = { owner: [], external: [], build: [] };
  for (const group of groups) {
    group.items.forEach((item, index) => {
      if (item.percent === 100) return;
      const entry = { id: `${group.id.replace(/^1(?=[A-Z])/, '1.')}.${index + 1}`, group: group.name, name: item.name, percent: item.percent, next: item.next, ownerAction: item.ownerAction };
      if (item.ownerAction) buckets.owner.push(entry);
      else if (waitingPattern.test(item.next)) buckets.external.push(entry);
      else buckets.build.push(entry);
    });
  }
  return buckets;
}

const label = { owner: 'Needs your input', external: 'Waiting on providers, licences or approvals', build: 'Kete can continue building' };

export function remainingMarkup(groups, { escape: esc }) {
  const buckets = sortRemaining(groups);
  const list = rows => `<ul class="remaining-items">${rows.map(row => `<li><b>${esc(row.id)}</b> ${esc(row.name)} <span class="remaining-pct">${row.percent}%</span>
    <small>${esc(row.ownerAction || row.next)}</small></li>`).join('')}</ul>`;
  return `<section class="investor-panel remaining-work" aria-labelledby="remainingTitle">
    <div class="investor-panel-head"><div><span class="investor-kicker">WHAT’S LEFT</span><h2 id="remainingTitle">Next steps, updated ${esc(ownerTodos.updated)}</h2></div></div>
    <h3>Your to-do list</h3>
    <ol class="remaining-todos">${ownerTodos.items.map(todo => `<li><b>${esc(todo.title)}</b> <span class="remaining-ref">${esc(todo.checklist)}</span><p>${esc(todo.detail)}</p></li>`).join('')}</ol>
    <h3>What Claude does next</h3>
    <ul class="remaining-claude">${claudeNext.map(text => `<li>${esc(text)}</li>`).join('')}</ul>
    ${Object.entries(buckets).map(([key, rows]) => `<details class="remaining-bucket"><summary>${esc(label[key])} <span>${rows.length}</span></summary>${rows.length ? list(rows) : '<p class="health-note">Nothing here.</p>'}</details>`).join('')}
  </section>`;
}
