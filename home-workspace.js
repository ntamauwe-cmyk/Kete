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

// ---------- Website home (information site; the app uses homeScreen) ----------
const siteProducts = [
  ['ng', 'green', 'Nigerian stocks', 'Own a piece of Nigeria’s biggest companies, listed on NGX.', 'Soon'],
  ['world', 'teal', 'African stocks', 'Kenya, South Africa, Ghana, Egypt and more, in one place.', 'Soon'],
  ['us', 'blue', 'US stocks and ETFs', 'Big US companies and funds, from small amounts.', 'Later'],
  ['bank', 'amber', 'Bonds', 'Steady, fixed returns paid on a schedule.', 'Later'],
  ['bill', 'coral', 'Treasury bills', 'Short-term savings backed by the government.', 'Later'],
  ['school', 'purple', 'Practice trading', 'Learn with US$10,000 of practice money. Free.', 'Free']
];

export function websiteHome() {
  const card = ([id, tone, name, line, status]) => `<article class="w-card">
    <span class="k-icon k-${tone}" aria-hidden="true">${icon(id)}</span>
    <span class="k-tag ${status === 'Soon' ? 'k-tag-green' : status === 'Free' ? 'k-tag-amber' : 'k-tag-grey'}">${status}</span>
    <h3>${name}</h3><p>${line}</p></article>`;
  return `<div class="w-site">
  <section class="w-hero">
    <div class="w-hero-text">
      <h1>Grow your money in Africa’s markets.</h1>
      <p>Stocks, bonds and more, in one simple app. Practise free first.</p>
      <div class="k-hero-actions"><button class="k-btn k-btn-gold" type="button" data-action="signup">Get started</button><button class="k-btn k-btn-ghost" type="button" data-scroll-to="get-app">Get the app</button></div>
    </div>
    <div class="w-phone" aria-hidden="true">
      <div class="w-phone-screen">
        <div class="w-phone-card">${heroArt}<span>My Kete</span><strong>Your basket</strong></div>
        ${siteProducts.slice(0, 4).map(([id, tone, name]) => `<div class="w-phone-row"><span class="k-icon k-${tone}">${icon(id)}</span><b>${name}</b></div>`).join('')}
        <div class="w-phone-tabs"><i></i><i></i><i></i><i></i><i></i></div>
      </div>
    </div>
  </section>

  <section class="w-section">
    <h2>One app. Many ways to invest.</h2>
    <p class="w-lead">Pick what suits your goals and how much risk you’re happy with.</p>
    <div class="w-grid">${siteProducts.map(card).join('')}</div>
  </section>

  <section class="w-section w-band">
    <h2>Your money stays safe</h2>
    <div class="w-grid w-grid-3">
      <article class="w-card w-plain"><span class="k-icon k-blue">${icon('lock')}</span><h3>Held by a licensed broker</h3><p>Kete never holds your money or shares.</p></article>
      <article class="w-card w-plain"><span class="k-icon k-teal">${icon('id')}</span><h3>Protected sign-in</h3><p>Email codes, trusted devices and passkeys.</p></article>
      <article class="w-card w-plain"><span class="k-icon k-amber">${icon('eye')}</span><h3>Every fee up front</h3><p>See the full cost before you confirm.</p></article>
    </div>
  </section>

  <section class="w-section">
    <h2>Start in three steps</h2>
    <ol class="w-steps">
      <li><b>1</b><h3>Create your account</h3><p>Free, in a few minutes.</p></li>
      <li><b>2</b><h3>Practise first</h3><p>Try trading with practice money.</p></li>
      <li><b>3</b><h3>Invest for real</h3><p>Verify your ID and pick what to own.</p></li>
    </ol>
  </section>

  <section class="w-section w-calc-wrap">
    <div><h2>See what regular saving can do</h2><p class="w-lead">Enter your own numbers. This is an example, not a promise.</p></div>
    <form class="w-calc" data-growth-calc>
      <label>Start with (₦)<input name="start" type="number" min="0" step="1000" value="50000" inputmode="numeric"></label>
      <label>Add each month (₦)<input name="monthly" type="number" min="0" step="1000" value="10000" inputmode="numeric"></label>
      <label>Years<input name="years" type="number" min="1" max="40" value="5" inputmode="numeric"></label>
      <label>Yearly growth you expect (%)<input name="rate" type="number" min="0" max="50" step="0.5" value="10" inputmode="decimal"></label>
      <output class="w-calc-out" data-growth-out></output>
    </form>
  </section>

  <section class="w-section w-app" id="get-app">
    <div>
      <h2>Get the Kete app</h2>
      <p class="w-lead">Coming soon to Google Play. The App Store will follow.</p>
      <div class="w-store-row">
        <span class="w-store" role="img" aria-label="Google Play, coming soon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 2.8v18.4c0 .4.4.6.7.4l15.8-9.2c.3-.2.3-.6 0-.8L4.7 2.4c-.3-.2-.7 0-.7.4z" fill="#ffba08"/></svg><span><small>Coming soon on</small>Google Play</span></span>
      </div>
    </div>
    <div class="w-app-icon" aria-hidden="true"><img src="/icons/icon-192.png" alt="" width="120" height="120"></div>
  </section>

  <section class="w-cta">
    <h2>Ready to start?</h2>
    <p>Open a free account and practise today.</p>
    <button class="k-btn k-btn-gold" type="button" data-action="signup">Create free account</button>
  </section>
</div>`;
}

export function mountGrowthCalculator(root) {
  const form = root.querySelector('[data-growth-calc]');
  if (!form) return;
  const out = form.querySelector('[data-growth-out]');
  const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });
  const update = () => {
    const value = name => Number(form.elements[name].value);
    const { paidIn, total } = growthProjection({ start: value('start'), monthly: value('monthly'), years: value('years'), rate: value('rate') });
    out.innerHTML = `<span>You put in</span><strong>${naira.format(paidIn)}</strong><span>Could grow to</span><strong class="w-big">${naira.format(total)}</strong>`;
  };
  form.addEventListener('input', update);
  update();
  root.querySelector('[data-scroll-to]')?.addEventListener('click', () => root.querySelector('#get-app')?.scrollIntoView({ behavior: 'smooth' }));
}

// Monthly compounding with the user's own numbers. Inputs are clamped: years 0-40, rate 0-50%.
export function growthProjection({ start, monthly, years, rate }) {
  const clean = value => Math.max(0, Number(value) || 0);
  const months = Math.round(Math.min(clean(years), 40) * 12);
  const monthlyRate = Math.min(clean(rate), 50) / 100 / 12;
  const growth = monthlyRate ? (1 + monthlyRate) ** months : 1;
  const total = clean(start) * growth + (monthlyRate ? clean(monthly) * (growth - 1) / monthlyRate : clean(monthly) * months);
  return { paidIn: clean(start) + clean(monthly) * months, total };
}

// Company logo from MyStocks (their self-hosted SVGs only), over a letters badge that shows if there is no logo.
export function stockLogoUrl(value) {
  return typeof value === 'string' && /^https:\/\/mystocks\.africa\/logos\/[A-Za-z0-9._-]+\.svg$/.test(value) ? value : null;
}

export function stockBadge(symbol, logoUrl, escape, className = 'k-avatar') {
  const letters = String(symbol || '').split('.')[0].replace(/[^A-Z0-9]/gi, '').slice(0, 3).toUpperCase();
  const logo = stockLogoUrl(logoUrl);
  return `<span class="${className}" aria-hidden="true">${escape(letters)}${logo ? `<img class="k-logo" src="${escape(logo)}" alt="" loading="lazy" decoding="async">` : ''}</span>`;
}
