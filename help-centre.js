// Help centre (checklist 1.L.4): a support assistant that answers only from Kete's own reviewed articles, names the
// article and where in Kete it applies, and hands off when it has no reliable answer. It never gives investment
// advice and sends account, order, funding and identity questions to the investor's provider or Kete support.
export const reviewed = '2026-12-10';

export const articles = [
  { id: 'what-kete-does', title: 'What Kete does and does not do', where: 'Overview', view: 'overview',
    keywords: 'what is kete about does do custody hold money broker provider orders execute licensed regulated', intent: /\b(hold|keep|custody|safe)\b.*\b(money|funds|investments|shares)\b/i,
    answer: 'Kete brings investment research, comparison and portfolio tools together. It does not hold your money or investments and does not place orders for customers. Your chosen licensed provider verifies your eligibility, collects investment funds, holds assets and executes orders.' },
  { id: 'record-trade', title: 'Recording a trade', where: 'Portfolio › Record a trade', view: 'portfolio',
    keywords: 'record add trade buy sell enter transaction initiate place order purchase how', intent: /\b(record|add|enter|initiate|place|make|log)\b.*\b(trade|transaction|purchase|buy|sale)\b/i,
    answer: 'Kete does not place trades. After a trade is completed with your broker, open Portfolio and choose Record a trade. Search for the investment or enter it from your broker confirmation, then enter the units, price per unit, any fees and the trade date. Kete uses these records for your holdings, cost basis and results. Nothing is sent to your broker.' },
  { id: 'delete-trade', title: 'Correcting or deleting a trade record', where: 'Portfolio › Trade history', view: 'portfolio',
    keywords: 'delete remove wrong mistake correct edit trade record history fix', intent: /\b(delete|remove|wrong|mistake|correct|undo|fix)\b.*\b(trade|record|transaction)\b/i,
    answer: 'In Portfolio › Trade history, choose Delete next to the record and confirm. To correct a record, delete it and record it again. Kete will not delete a purchase while a later recorded sale of the same investment depends on its units; delete that sale first. Deleting a record does not affect your broker account.' },
  { id: 'prices', title: 'Where prices come from and why they are delayed', where: 'Portfolio › Holdings', view: 'portfolio',
    keywords: 'price prices quote delayed delay minutes real time live stale value market data mystocks source',
    answer: 'Holdings use the latest available MyStocks Africa sandbox prices, delayed by about 15 minutes. Each quote shows when it was observed where the provider supplies a time, and stale quotes are labelled. When no quote is available Kete says so rather than estimating a price, and values fall back to your recorded cost where noted.' },
  { id: 'risk-limits', title: 'Setting personal risk limits', where: 'Portfolio › Your risk limits', view: 'portfolio',
    keywords: 'risk limits limit alert largest holding stocks etfs fewest holdings percent concentration breach',
    answer: 'Your risk limits set the largest share any one holding may take, the most you want in stocks and ETFs, and the fewest holdings per currency. Suggested values come from your risk questionnaire. When a limit is exceeded, an alert appears on your portfolio; Kete shows it only in the app. Setting a percentage to 100 effectively turns that limit off. You can change or remove your limits at any time.' },
  { id: 'risk-profile', title: 'The risk questionnaire', where: 'Plan › Risk questionnaire', view: 'plan',
    keywords: 'risk questionnaire profile conservative balanced growth aggressive band answers retake change',
    answer: 'The risk questionnaire on the Plan page asks about your time horizon, need for the money, cash reserves, experience and reaction to a fall. It places you in a conservative, balanced or growth band. Submitting it again saves a new profile, and Kete uses your latest one.' },
  { id: 'model-plans', title: 'Model plans and where new money could go', where: 'Portfolio › Model plans', view: 'portfolio',
    keywords: 'model plan plans allocation diversify diversification new money deposit invest split mix rebalance buy next',
    answer: 'Model plans are general conservative, balanced and aggressive mixes of asset classes. They are not personal advice and do not name investments. After you complete the risk questionnaire, Kete compares your holdings with a plan and can show how new money might be spread across asset classes without selling anything. A plan riskier than your profile needs your confirmation first.' },
  { id: 'statement', title: 'Downloading a statement', where: 'Portfolio › Account statement', view: 'portfolio',
    keywords: 'statement download pdf csv export print report period activity document',
    answer: 'In Portfolio › Account statement, choose the period and select Show statement. Use Print or save as PDF, or Download CSV. The statement is prepared from trades you recorded; it is not a broker statement, and your provider’s statement remains the official record.' },
  { id: 'tax', title: 'Purchase lots and tax', where: 'Portfolio › Purchase lots', view: 'portfolio',
    keywords: 'tax taxes lots fifo capital gains cost basis holding period report',
    answer: 'Purchase lots show each recorded purchase, what remains of it and how sales were matched, first in, first out. Your portfolio totals use weighted average cost, so results can differ. Kete does not calculate tax or give tax suggestions; rules differ by country, so confirm with a tax professional.' },
  { id: 'goals', title: 'Savings goals', where: 'Plan › Wealth goals', view: 'plan',
    keywords: 'goal goals saving savings retirement home education emergency relocation target monthly',
    answer: 'On the Plan page, add a goal for retirement, a home, education, an emergency fund or relocation with a target amount, the amount saved and a target date. Kete shows the monthly saving needed, assuming steady contributions and no returns. You update the saved amount yourself and can edit or delete a goal at any time.' },
  { id: 'device-verification', title: 'Verifying this browser', where: 'Portfolio › Account security', view: 'security',
    keywords: 'verify device browser verification email link new device not verified orders funding blocked',
    answer: 'A new browser starts unverified. You can view your account, but order and funding actions need verification. In Account security, choose Email me a verification code, then type the code from the email. You can read the email on any device, such as your phone or another browser.' },
  { id: 'delete-account', title: 'Deleting your account', where: 'Portfolio › Account security', view: 'security',
    keywords: 'delete close remove account erase data deletion cancel leave privacy',
    answer: 'In Account security, scroll to Delete my account, type DELETE and confirm. You must be on a verified browser and have signed in within the last 15 minutes. Cancel Kete Plus first. Your investments at the broker are not affected. You can also email accounts@ketecapital.com.' },
  { id: 'sessions', title: 'Seeing and ending sign-ins', where: 'Portfolio › Account security', view: 'security',
    keywords: 'session sessions sign out signed in other device logout end remove suspicious unknown network',
    answer: 'Account security lists every active sign-in with its device, network prefix and times. You can end one session, sign out all other sessions, or remove a device. If you see a sign-in you do not recognise, end it and change your password.' },
  { id: 'activity-log', title: 'Your security activity log', where: 'Portfolio › Account security', view: 'security',
    keywords: 'activity log history security events audit sign in record',
    answer: 'Account security shows recent security events such as sign-ins, new devices, verification and session changes. Entries cannot be edited or deleted and are chained so later changes can be detected. Kete stores only a network prefix, not your full IP address.' },
  { id: 'data-protection', title: 'How Kete protects your data', where: 'Account security', view: 'security',
    keywords: 'data privacy protection encryption secure safe personal information stored',
    answer: 'Kete sends data only over encrypted connections, stores it in a database with encryption at rest, and uses row-level rules so only you can read your own records. Provider keys stay on Kete’s servers and never reach your browser.' },
  { id: 'inflation', title: 'Inflation and purchasing power', where: 'Plan › Inflation and purchasing power', view: 'plan',
    keywords: 'inflation purchasing power cpi prices world bank cash value',
    answer: 'The Plan page shows how inflation could reduce what your money buys. Observed figures come from the World Bank’s consumer price index for each supported currency’s country, with the source and update date shown. The calculator also accepts your own assumption.' }
];

// Questions Kete must not answer itself.
const routes = [
  { kind: 'advice', pattern: /\b(should i (buy|sell|invest)|is .+ a good (buy|investment|stock)|which (stock|etf|fund|bond)s? (should|to)|recommend|best (stock|etf|investment|fund)s?|will .+ (go up|rise|fall)|price target for)\b/i,
    reply: 'Kete cannot tell you whether to buy or sell a particular investment. Model plans, the health check and your risk limits can help you review your own portfolio, and a licensed adviser can give personal advice.' },
  { kind: 'provider', pattern: /\b(withdraw\w*|deposit\w*|fund(ing)? my|payments?|refunds?|transfers?|kyc|bvn|nin|settlement|cancel (my )?order)\b|\border\b.*\b(status|failed|stuck|pending|rejected|not (filled|executed))\b|\bdividends?\b.*\b(not|missing|late)\b/i,
    reply: 'Money movements, orders, identity checks and dividends are handled by your investment provider, which holds your account. Contact your provider’s support for these.' }
];

const stop = new Set('a an and are can do does for from how i in is it kete me my of on or the to what when where which why with you your'.split(' '));
const words = text => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(word => word.length > 1 && !stop.has(word));
// Word variants match on a shared stem: verified/verify/verification, prices/price, delayed/delay.
const sameWord = (a, b) => {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  if (short < 4) return false;
  let shared = 0;
  while (shared < short && a[shared] === b[shared]) shared++;
  return shared >= Math.min(5, short) && shared >= short - 1;
};

export function answer(question) {
  const text = String(question ?? '').trim().slice(0, 300);
  if (text.length < 3) return { kind: 'empty' };
  for (const route of routes) if (route.pattern.test(text)) return { kind: route.kind, reply: route.reply };
  const asked = [...new Set(words(text))];
  if (!asked.length) return { kind: 'handoff' };
  const scored = articles.map(article => {
    const vocabulary = [...new Set([...words(article.keywords), ...words(article.title)])];
    const hits = asked.filter(word => vocabulary.some(term => sameWord(word, term))).length;
    const intent = Boolean(article.intent?.test(text));
    return { article, hits, intent, weight: hits + (intent ? 2 : 0), score: hits / asked.length };
  }).sort((a, b) => b.weight - a.weight || b.score - a.score);
  const [best, next] = scored;
  // A reliable answer needs two matching terms (one for a one-word question, or with a matching intent phrase)
  // and must stand clear of the next article.
  const enough = best.hits >= 2 || (best.hits === 1 && (asked.length === 1 || best.intent));
  if (!enough || (next && next.weight === best.weight)) {
    return { kind: 'handoff', suggestions: scored.filter(item => item.hits).slice(0, 3).map(item => item.article) };
  }
  return { kind: 'article', article: best.article, related: scored.slice(1).filter(item => item.hits >= 2).slice(0, 2).map(item => item.article) };
}

// escape must HTML-escape any value. supportEmail is the configured support mailbox, or empty when none is set.
export function mountHelpCentre(host, { escape: esc, supportEmail = '' }) {
  host.innerHTML = `<section class="investor-page help-centre"><header class="investor-heading"><div><span class="investor-kicker">SUPPORT</span><h1>Help centre</h1>
    <p>Ask a question about using Kete. Answers come only from Kete’s help articles, reviewed ${esc(reviewed)}.</p></div></header>
    <form class="planning-form help-form" role="search"><div class="planning-fields"><label>Your question<input name="question" type="search" maxlength="300" required autocomplete="off" placeholder="e.g. How do I record a trade?"></label></div>
    <div class="provider-actions"><button class="investor-primary" type="submit">Find an answer</button></div></form>
    <div class="help-answer" data-help-answer aria-live="polite"></div>
    <section class="investor-panel"><div class="investor-panel-head"><div><span class="investor-kicker">ALL ARTICLES</span><h2>Browse help</h2></div></div>
      ${articles.map(article => `<details class="help-article" id="help-${esc(article.id)}"><summary>${esc(article.title)}</summary><p>${esc(article.answer)}</p><p class="help-where">Where: ${esc(article.where)} · <button class="investor-text-button" type="button" data-view="${esc(article.view)}">Open</button></p></details>`).join('')}
    </section>
    <p class="health-disclaimer">The help centre explains how Kete works. It does not give investment, tax or legal advice.</p>
  </section>`;
  const output = host.querySelector('[data-help-answer]');
  const contact = supportEmail
    ? `Email Kete support at <a href="mailto:${esc(supportEmail)}">${esc(supportEmail)}</a>.`
    : 'Kete’s support mailbox is being set up. For account, order, payment or identity questions, contact your investment provider.';
  host.querySelector('.help-form').addEventListener('submit', event => {
    event.preventDefault();
    const result = answer(event.currentTarget.elements.question.value);
    const link = article => `<a href="#help-${esc(article.id)}" data-help-open="${esc(article.id)}">${esc(article.title)}</a>`;
    if (result.kind === 'empty') { output.innerHTML = '<p class="health-note">Type a question of at least three characters.</p>'; return; }
    if (result.kind === 'article') {
      output.innerHTML = `<article class="investor-panel help-result"><h2>${esc(result.article.title)}</h2><p>${esc(result.article.answer)}</p>
        <p class="help-where">Source: Kete help article “${esc(result.article.title)}”, reviewed ${esc(reviewed)}. Where: ${esc(result.article.where)}.</p>
        ${result.related.length ? `<p class="help-where">Related: ${result.related.map(link).join(' · ')}</p>` : ''}
        <p class="help-where">Not what you needed? ${contact}</p></article>`;
      return;
    }
    if (result.kind === 'advice' || result.kind === 'provider') {
      output.innerHTML = `<article class="investor-panel help-result"><p>${esc(result.reply)}</p>${result.kind === 'provider' ? `<p class="help-where">${contact}</p>` : ''}</article>`;
      return;
    }
    output.innerHTML = `<article class="investor-panel help-result"><p>I don’t have a reliable answer to that in Kete’s help articles, so I won’t guess.</p>
      ${result.suggestions?.length ? `<p class="help-where">These may help: ${result.suggestions.map(link).join(' · ')}</p>` : ''}
      <p class="help-where">${contact}</p></article>`;
  });
  host.addEventListener('click', event => {
    const target = event.target.closest('[data-help-open]');
    if (!target) return;
    event.preventDefault();
    const node = host.querySelector(`#help-${CSS.escape(target.dataset.helpOpen)}`);
    if (node) { node.open = true; node.scrollIntoView({ block: 'center' }); node.querySelector('summary').focus(); }
  });
}
