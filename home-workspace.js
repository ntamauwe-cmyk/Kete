// Simple Home and Invest screens: one line per item, an icon each, no fine print.
// Product status is honest: "Soon" opens with MyStocks approval, "Later" needs a provider Kete does not have yet.
const icon = name => ({
  ng: '<span class="k-flag">NG</span>',
  us: '<span class="k-flag">US</span>',
  world: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  bank: '<svg viewBox="0 0 24 24"><path d="M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18"/></svg>',
  bill: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/></svg>',
  school: '<svg viewBox="0 0 24 24"><path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5"/></svg>',
  id: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2"/><path d="M14 10h4M14 14h3"/></svg>',
  target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 19h16M6 15l4-4 3 3 5-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M8 11h2l1-2 2 4 1-2h2"/></svg>',
  scale: '<svg viewBox="0 0 24 24"><path d="M12 4v16M5 20h14M6 8h12M6 8l-3 6a3 3 0 0 0 6 0zM18 8l-3 6a3 3 0 0 0 6 0z"/></svg>'
}[name] || '');

const heroArt = `<svg class="k-art" viewBox="0 0 320 200" aria-hidden="true">
  <defs><linearGradient id="kArtLine" x1="0" x2="1"><stop offset="0" stop-color="#ffba08" stop-opacity=".2"/><stop offset="1" stop-color="#ffba08"/></linearGradient>
  <linearGradient id="kArtFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffba08" stop-opacity=".28"/><stop offset="1" stop-color="#ffba08" stop-opacity="0"/></linearGradient></defs>
  <g fill="#ffffff" opacity=".07">${[0,1,2,3,4].map(r => [0,1,2,3,4,5,6].map(c => `<rect x="${150 + c * 24}" y="${r * 24 - 6}" width="18" height="18" rx="5"/>`).join('')).join('')}</g>
  <path d="M0 170 L40 150 L80 158 L120 120 L160 132 L200 92 L240 100 L280 58 L320 40 L320 200 L0 200 Z" fill="url(#kArtFill)"/>
  <path d="M0 170 L40 150 L80 158 L120 120 L160 132 L200 92 L240 100 L280 58 L320 40" fill="none" stroke="url(#kArtLine)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="280" cy="58" r="7" fill="#ffba08"/><circle cx="280" cy="58" r="14" fill="#ffba08" opacity=".25"/>
</svg>`;

export const products = Object.freeze([
  { id: 'ng', name: 'Nigerian stocks', line: 'Own shares in companies on NGX', tone: 'green', status: 'soon', view: 'explore', exchange: 'NGX' },
  { id: 'world', name: 'African stocks', line: 'Kenya, South Africa, Ghana and 8 more', tone: 'teal', status: 'soon', view: 'explore', exchange: '' },
  { id: 'us', name: 'US stocks', line: 'Big US companies and funds', tone: 'blue', status: 'later' },
  { id: 'bank', name: 'Bonds', line: 'Fixed returns, paid on a schedule', tone: 'amber', status: 'later' },
  { id: 'bill', name: 'Treasury bills', line: 'Short-term government savings', tone: 'coral', status: 'later' },
  { id: 'school', name: 'Practice', line: 'Learn with practice money', tone: 'amber', status: 'free', view: 'practice' }
]);

const tag = { soon: ['Soon', 'k-tag-green'], later: ['Later', 'k-tag-grey'], free: ['Free', 'k-tag-amber'] };

function row({ id, name, line, tone, status, view, exchange }, esc) {
  const [label, tagClass] = tag[status] || ['', ''];
  const inner = `<span class="k-icon k-${tone}" aria-hidden="true">${icon(id)}</span><span class="k-text"><strong>${esc(name)}</strong><small>${esc(line)}</small></span>${label ? `<span class="k-tag ${tagClass}">${label}</span>` : ''}`;
  return view
    ? `<button class="k-row" type="button" data-view="${view}"${exchange !== undefined ? ` data-market-exchange="${esc(exchange)}"` : ''}>${inner}<span class="k-chevron" aria-hidden="true">›</span></button>`
    : `<div class="k-row k-row-muted">${inner}</div>`;
}

// Kete's own tools, each one line.
function innovations(esc) {
  return [
    row({ id: 'heart', name: 'Basket health', line: 'One score for how balanced you are', tone: 'green', view: 'portfolio' }, esc),
    row({ id: 'scale', name: 'True cost check', line: 'All fees side by side, before you buy', tone: 'teal', view: 'compare' }, esc),
    row({ id: 'target', name: 'Goal plans', line: 'What to put away each month', tone: 'purple', view: 'plan' }, esc),
    row({ id: 'school', name: 'Practice first', line: 'Trade with practice money, risk free', tone: 'amber', view: 'practice' }, esc)
  ].join('');
}

export function investScreen({ signedIn, escape: esc }) {
  return `<section class="k-page">
    <h1 class="k-title">Invest</h1>
    <p class="k-sub">Pick what you want to own.</p>
    <div class="k-list k-products">${products.map(product => row(product, esc)).join('')}</div>
    <div class="k-list k-list-gap">
      ${row({ id: 'id', name: signedIn ? 'Your investing account' : 'Open an investing account', line: 'Verify your ID and link MyStocks', tone: 'teal', view: 'broker' }, esc)}
    </div>
    <p class="k-foot">Investing involves risk. Your money and shares are held by a licensed broker, never by Kete.</p>
  </section>`;
}

export function homeScreen({ signedIn, name, escape: esc }) {
  const first = String(name || '').trim().split(/\s+/)[0];
  if (!signedIn) {
    return `<section class="k-page">
      <div class="k-hero">${heroArt}
        <h1>Invest in Africa’s markets.<br>One simple app.</h1>
        <p>Practise free, then own real shares through a licensed broker.</p>
        <div class="k-hero-actions"><button class="k-btn k-btn-gold" type="button" data-action="signup">Create free account</button><button class="k-btn k-btn-ghost" type="button" data-action="account">Sign in</button></div>
      </div>
      <h2 class="k-h2">What you can invest in</h2>
      <div class="k-list k-products">${products.map(product => row(product, esc)).join('')}</div>
      <h2 class="k-h2">Only on Kete</h2>
      <div class="k-list">${innovations(esc)}</div>
      <h2 class="k-h2">Why Kete</h2>
      <div class="k-list">
        ${row({ id: 'lock', name: 'Your money stays with the broker', line: 'Kete never holds your money', tone: 'blue' }, esc)}
        ${row({ id: 'eye', name: 'Every fee shown first', line: 'See the cost before you confirm', tone: 'teal' }, esc)}
        ${row({ id: 'chart', name: 'Real prices, never made up', line: 'Each price shows its source and time', tone: 'amber' }, esc)}
      </div>
    </section>`;
  }
  return `<section class="k-page">
    <p class="k-sub">${first ? `Hello, ${esc(first)}` : 'Welcome back'}</p>
    <div class="k-card">${heroArt}
      <span>Your basket of investments</span>
      <strong>My Kete</strong>
      <div class="k-hero-actions"><button class="k-btn k-btn-gold" type="button" data-view="invest">Invest</button><button class="k-btn k-btn-blue" type="button" data-view="portfolio">Open My Kete</button></div>
    </div>
    <h2 class="k-h2">Only on Kete</h2>
    <div class="k-list">${innovations(esc)}</div>
    <h2 class="k-h2">Get started</h2>
    <div class="k-list">
      ${row({ id: 'id', name: 'Verify your identity', line: 'Needed before your first real trade', tone: 'teal', view: 'broker' }, esc)}
      ${row({ id: 'eye', name: 'Watch prices', line: 'Get told when a price hits your target', tone: 'blue', view: 'alerts' }, esc)}
    </div>
  </section>`;
}
