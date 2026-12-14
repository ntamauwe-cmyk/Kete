import { mountLaunchChecks, mountProviderWorkspace } from './provider-workspace.js';
import { mountInstrumentPicker } from './instrument-picker.js';
import { mountInvestWorkspace } from './invest-workspace.js';
import { mountPracticeWorkspace } from './practice-workspace.js';
import { mountPlanningWorkspace } from './planning-workspace.js';
import { valueHoldings } from './portfolio-valuation.js';
import { portfolioHealthPanel } from './portfolio-health.js';
import { mountModelPlans, planReviewLink, planReviewMarkup } from './model-allocations.js';
import { limitAlertMarkup, mountRiskLimits } from './risk-limits.js';
import { contributionMarkup } from './next-contribution.js';
import { taxLotsMarkup } from './tax-lots.js';
import { mountStatement } from './account-statement.js';
import { currencies as planningCurrencies } from './wealth-planning.js';
import { deletionBlocker } from './trade-records.js';
import { captureInputs, restoreInputs, trackEdits } from './preserve-inputs.js';
import { mountHelpCentre } from './help-centre.js';
import { summarizeRecordedTrades } from './portfolio-ledger.js';
import { companyResearchSymbol, mountCompanyResearch, researchListingSymbol } from './company-research.js';
import { mountLearnWorkspace } from './learn-workspace.js';
import { mountWatchlistWorkspace } from './watchlist-workspace.js';
import { mountPriceAlertWorkspace } from './price-alert-workspace.js';
import { mountChecklistWorkspace } from './checklist-workspace.js';
import { confirmedSignupEmail, readSignupCallback } from './registration-confirmation.js';
import { mountVerificationWorkspace } from './verification-workspace.js';
import { canUsePasskeys, createPasskeyAuth, passkeySignInSession, withPasskeyAccount } from './passkey-auth.js';
import { mountPasskeyWorkspace } from './passkey-workspace.js';
import { mountAuthenticatorChallenge, mountAuthenticatorSettings } from './authenticator-workspace.js';
import { hasSecondFactorAssurance, requiresSecondFactor } from './mfa-session.js';
import { indexMarketQuotes, quoteForListing, quoteValues } from './market-quotes.js';
import { mountFxWorkspace } from './fx-workspace.js';
import { mountSecResearch } from './sec-research-workspace.js';
import { mountChartWorkspace } from './chart-workspace.js';
import {
  deviceLabel, deviceSecret, readDeviceCallback, replaceDeviceSecret, saveDeviceChallenge, takeDeviceChallenge, tokenClaims
} from './device-security.js';
import { mountDeviceSecurity, mountFraudQueue, mountSecurityAudit } from './security-workspace.js';
import { mountAccountDeletion } from './account-deletion.js';
import { watchPasswordFields } from './password-visibility.js';
import { homeScreen, investScreen, websiteHome, mountGrowthCalculator, stockBadge } from './home-workspace.js';
import { detectAppMode, registerOfflineScreen } from './app-mode.js';
import { stockRisk, latestDay } from './stock-risk.js';
const inApp = detectAppMode();
registerOfflineScreen();
document.addEventListener('error', event => { if (event.target?.classList?.contains('k-logo')) event.target.remove(); }, true);
// Admin and build-status pages stay on the website; the app shows investor pages only.
const websiteOnlyViews = new Set(['checklist', 'operations', 'providers', 'research', 'us-filings']);

const supabaseUrl = document.querySelector('meta[name="kete-supabase-url"]')?.content;
const supabaseKey = document.querySelector('meta[name="kete-supabase-key"]')?.content;
const host = document.getElementById('pageContent');
const sessionKey = 'kete.auth.session.v1';
const deviceSessionKey = 'kete.device.session.v1';
const riskProfileFields = 'horizon,liquidity,reserves,experience,volatility,risk_band';
const goalFields = 'id,kind,title,currency,target_amount,saved_amount,target_date';
const verificationRequestPath = 'investor_verification_requests?select=requested_at&limit=1';
const marketPreviewHost = 'kete-git-kete-brand-assets-rae-horison-technologies.vercel.app';
const authenticatorEnabled = import.meta.env.VITE_KETE_AUTHENTICATOR_ENABLED === 'true';
const passkeysAvailable = canUsePasskeys(import.meta.env.VITE_KETE_PASSKEY_ORIGIN, {
  origin: location.origin,
  secure: window.isSecureContext,
  webAuthn: Boolean(window.PublicKeyCredential && navigator.credentials?.get && navigator.credentials?.create)
});
let navigationVersion = 0;
let marketVersion = 0;
let isAdmin = false;
let signInDestination = 'portfolio';
let selectedCompany = null;
let sessionRefresh;
const model = { view: 'overview', user: null, profile: null, transactions: [], watchlist: new Set(), compare: new Set(), assets: [], quotes: new Map(), portfolioQuotes: [], portfolioQuoteError: '', marketQuery: '', marketClass: '', marketExchange: '', marketCursor: '', marketHasMore: false, marketError: '', marketLoading: false, searchTimer: null };
const session = () => { try { return JSON.parse(localStorage.getItem(sessionKey) || 'null'); } catch { return null; } };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const money = (value, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value || 0));
const quoteDate = quote => { const raw = quote.asOf || quote.dataQuality?.asOf || quote.lastPriceUpdate || quote.timestamp || quote.updatedAt || quote.updated_at; if (!raw) return ''; const date = new Date(raw); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); };
const toast = message => { const node = document.getElementById('toast'); node.textContent = message; node.classList.add('show'); window.setTimeout(() => node.classList.remove('show'), 3200); };

async function authRequest(path, body) {
  const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, { method: 'POST', headers: { apikey: supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.msg || payload.message || payload.error_description || 'We could not complete that account request.');
    error.status = response.status;
    error.code = payload.error_code || payload.code;
    throw error;
  }
  return payload;
}

async function refreshSession() {
  let current = session();
  if (!current?.refresh_token) return null;
  if (current.expires_at && current.expires_at > Math.floor(Date.now() / 1000) + 60) return current;
  if (!sessionRefresh) {
    const previousToken = current.refresh_token;
    sessionRefresh = authRequest('token?grant_type=refresh_token', { refresh_token: previousToken })
      .then(payload => {
        if (session()?.refresh_token !== previousToken) return session();
        const refreshed = { ...payload, expires_at: Math.floor(Date.now() / 1000) + (payload.expires_in || 3600) };
        localStorage.setItem(sessionKey, JSON.stringify(refreshed));
        return refreshed;
      })
      .catch(error => {
        if (![400, 401, 403].includes(error.status)) throw error;
        if (session()?.refresh_token === previousToken) localStorage.removeItem(sessionKey);
        return session();
      })
      .finally(() => { sessionRefresh = null; });
  }
  return sessionRefresh;
}

async function db(path, { method = 'GET', body, prefer } = {}) {
  const active = await refreshSession();
  if (!active?.access_token) throw new Error('Sign in to access your investment workspace.');
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, { method, headers: { apikey: supabaseKey, Authorization: `Bearer ${active.access_token}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const payload = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || payload.details || 'Your account data could not be loaded.');
    error.status = response.status;
    error.code = payload.code;
    throw error;
  }
  return payload;
}

// PostgREST reports a table that has not been created yet (an unapplied migration) as 404 / PGRST205.
const missingTable = error => error?.status === 404 || error?.code === 'PGRST205';
const riskLimitFields = 'max_holding_pct,max_growth_pct,min_holdings,alerts_enabled,updated_at';

async function sandboxRequest(body) {
  const active = await refreshSession();
  if (!active?.access_token) throw new Error('Sign in again to open the test workspace.');
  const response = await fetch('/api/mystocks-sandbox', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + active.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'The MyStocks test service is unavailable.');
    error.code = result.code;
    error.status = response.status;
    throw error;
  }
  return result;
}

async function postWithSession(path, body, fallback) {
  const active = await refreshSession();
  if (!active?.access_token) throw new Error('Sign in again to continue.');
  const response = await fetch(path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + active.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || fallback);
    Object.assign(error, { code: result.code, status: response.status, mode: result.mode });
    throw error;
  }
  return result;
}
// Deletes the signed-in investor's account on the server, then forgets this browser's session.
async function deleteAccount(confirm) {
  await postWithSession('/api/account', { action: 'delete', confirm }, 'Your account could not be deleted.');
  localStorage.removeItem(sessionKey);
  localStorage.removeItem(deviceSessionKey);
  await loadAccount();
  await show('account', 'signin', 'Your Kete account has been deleted. Thank you for using Kete.');
}
const practiceRequest = body => postWithSession('/api/practice', body, 'Practice trading is unavailable.');
const billingRequest = body => postWithSession('/api/billing', body, 'Kete Plus billing is unavailable.');

async function brokerRequest(body) {
  const active = await refreshSession();
  if (!active?.access_token) throw new Error('Sign in again to continue.');
  const response = await fetch('/api/broker', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + active.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'The broker connection is unavailable.');
    Object.assign(error, { code: result.code, status: response.status, mode: result.mode });
    throw error;
  }
  return result;
}

async function changeAccountRow(path, method, body) {
  const rows = await db(path, { method, body, prefer: 'return=representation' });
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('This entry could not be updated. Refresh the page and try again.');
  return rows[0];
}

const rpc = (name, body = {}) => db('rpc/' + name, { method: 'POST', body });
const recordSecurityEvent = (eventType, detail = {}) => rpc('kete_record_security_event', { event_type: eventType, detail }).catch(() => {});

// Links this sign-in to the browser's device secret once per Auth session.
async function registerDevice() {
  const active = await refreshSession();
  const sessionId = active?.access_token ? tokenClaims(active.access_token)?.session_id : null;
  if (!sessionId || localStorage.getItem(deviceSessionKey) === sessionId) return;
  const body = () => ({ device_secret: deviceSecret(localStorage), device_label: deviceLabel(navigator.userAgent) });
  let result = await rpc('kete_register_session', body());
  if (result?.status === 'revoked') {
    replaceDeviceSecret(localStorage);
    result = await rpc('kete_register_session', body());
  }
  if (['verified', 'unverified'].includes(result?.status)) localStorage.setItem(deviceSessionKey, sessionId);
}

async function requestDeviceVerification() {
  const active = await refreshSession();
  if (!active?.user?.email) throw new Error('Sign in again to verify this device.');
  saveDeviceChallenge(localStorage, active.user.id);
  await authRequest(`otp?redirect_to=${encodeURIComponent(location.origin)}`, { email: active.user.email, create_user: false });
  await recordSecurityEvent('device_verification_requested');
}

function endSession(accessToken, scope = 'local') {
  return fetch(`${supabaseUrl}/auth/v1/logout?scope=${scope}`, {
    method: 'POST', headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` }
  }).catch(() => {});
}

// Stores the fresh email-verified session in this browser and marks this browser's device as verified.
async function adoptVerifiedSession(tokens, user, previous) {
  const claims = tokenClaims(tokens.accessToken);
  localStorage.setItem(sessionKey, JSON.stringify({
    access_token: tokens.accessToken, refresh_token: tokens.refreshToken, token_type: 'bearer', user,
    expires_in: tokens.expiresIn, expires_at: tokens.expiresAt || Math.floor(Date.now() / 1000) + tokens.expiresIn
  }));
  const result = await rpc('kete_verify_device', { device_secret: deviceSecret(localStorage), device_label: deviceLabel(navigator.userAgent) });
  if (result?.status !== 'verified') throw new Error('This device could not be verified. Request a new code from Account security.');
  localStorage.setItem(deviceSessionKey, claims.session_id);
  if (previous?.access_token && previous.user?.id === user.id) await endSession(previous.access_token);
}

// The code from the email can be read anywhere (phone, another browser) and typed into the browser being verified.
async function confirmDeviceCode(code) {
  const previous = await refreshSession();
  if (!previous?.user?.email) throw new Error('Sign in again to verify this device.');
  const token = String(code ?? '').replace(/\s+/g, '');
  if (!/^\d{6,10}$/.test(token)) throw new Error('Enter the code from the email.');
  let result;
  try {
    result = await authRequest('verify', { type: 'email', email: previous.user.email, token });
  } catch {
    throw new Error('That code is wrong or has expired. Check the latest email, or send a new code.');
  }
  const challenge = takeDeviceChallenge(localStorage, result.user?.id);
  if (challenge !== 'valid' || result.user?.id !== previous.user.id) {
    await endSession(result.access_token);
    throw new Error(challenge === 'expired' ? 'This code expired. Send a new one.' : 'Send a code from this browser first, then enter it here.');
  }
  await adoptVerifiedSession({ accessToken: result.access_token, refreshToken: result.refresh_token,
    expiresIn: Number(result.expires_in) || 3600, expiresAt: Number(result.expires_at) || 0 }, result.user, previous);
}

// The emailed link signs in with a fresh session. It verifies only the browser that requested it.
async function finishDeviceVerification(callback) {
  history.replaceState(null, '', location.pathname);
  if (callback.status !== 'check') {
    await show('account', 'signin', 'This verification link has expired or was already used. Sign in and request a new one from Account security.');
    return;
  }
  const claims = tokenClaims(callback.accessToken);
  const previous = session();
  const challenge = takeDeviceChallenge(localStorage, claims?.sub);
  if (challenge !== 'valid') {
    await endSession(callback.accessToken);
    const message = challenge === 'expired'
      ? 'This verification link expired. Request a new one from Account security.'
      : 'This browser was not verified. Go back to the browser you are signing in on and type the code from the email there.';
    if (previous?.user?.id) { await show('security'); toast(message); }
    else await show('account', 'signin', message);
    return;
  }
  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: supabaseKey, Authorization: `Bearer ${callback.accessToken}` }, signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error('The verification link could not be confirmed.');
    const user = await response.json();
    await adoptVerifiedSession(callback, user, previous);
    await show('security');
    toast('This device is verified.');
  } catch (error) {
    await show('security');
    toast(error.message);
  }
}

async function loadVerificationRequest() {
  const rows = await db(verificationRequestPath);
  return rows[0] ?? null;
}

async function submitVerificationRequest() {
  await db('investor_verification_requests?on_conflict=user_id', {
    method: 'POST',
    body: { request_version: 1 },
    prefer: 'resolution=ignore-duplicates,return=minimal,missing=default'
  });
  const request = await loadVerificationRequest();
  if (!request) throw new Error('Verification request could not be confirmed.');
  return request;
}

async function managePasskeys(userId, operation) {
  const auth = await createPasskeyAuth(supabaseUrl, supabaseKey);
  const active = await refreshSession();
  if (active?.user?.id !== userId) throw new Error('Sign in again to manage your passkeys.');
  return withPasskeyAccount(auth, active, session, async account => {
    const { data, error } = await operation(account);
    if (error) throw error;
    return data;
  });
}

async function useAuthenticator(code, factorId, canContinue) {
  const current = await refreshSession();
  await managePasskeys(current?.user?.id, async auth => {
    const result = await auth.mfa.challengeAndVerify({ factorId, code });
    if (result.error) return result;
    const verified = await auth.getSession();
    if (verified.error) return verified;
    const upgraded = verified.data.session;
    if (upgraded?.user?.id !== current.user.id || !hasSecondFactorAssurance(upgraded.access_token) ||
        session()?.refresh_token !== current.refresh_token || !canContinue()) throw new Error('Sign in again to verify your account.');
    localStorage.setItem(sessionKey, JSON.stringify(upgraded));
    return result;
  });
}

async function signOut() {
  const current = session();
  if (current?.access_token) {
    await recordSecurityEvent('sign_out', { scope: 'local' });
    void endSession(current.access_token, 'local');
  }
  localStorage.removeItem(sessionKey);
  localStorage.removeItem(deviceSessionKey);
  await loadAccount();
  await show('account');
  toast('You have signed out.');
}

async function alpacaPaperRequest(search) {
  const active = await refreshSession();
  if (!active?.access_token) throw new Error('Sign in again to view Alpaca paper data.');
  const response = await fetch('/api/alpaca-paper?' + new URLSearchParams({ search }), {
    headers: { Authorization: 'Bearer ' + active.access_token }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'Alpaca paper data is unavailable.');
  return result;
}

async function adminHeaders() {
  const active = await refreshSession();
  if (!active?.access_token) throw new Error('Sign in again to open this workspace.');
  return { Authorization: `Bearer ${active.access_token}` };
}

async function checklistRequest() {
  const response = await fetch('/api/checklist', { headers: await adminHeaders() });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'The checklist could not be loaded.');
  return result;
}

async function companyResearchRequest(parameters) {
  const response = await fetch('/api/mystocks-research?' + new URLSearchParams(parameters), {
    headers: await adminHeaders()
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'MyStocks company research is unavailable.');
  return result;
}

async function alpacaOrderRequest(input = {}) {
  const headers = await adminHeaders();
  const writing = input.action === 'submit' || input.action === 'cancel';
  const path = '/api/alpaca-orders' + (input.reference && !writing ? '?' + new URLSearchParams({ reference: input.reference }) : '');
  const response = await fetch(path, writing
    ? { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(input) }
    : { headers });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || 'The Alpaca paper workspace is unavailable.');
    error.status = response.status;
    error.code = result.code;
    throw error;
  }
  return result;
}

function setActiveNavigation(view) {
  document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.view === view || (view === 'explore' && item.dataset.view === 'explore')));
  const name = { portfolio: 'My Kete', plan: 'Plan', learn: 'Learn', watchlist: 'Watchlists', alerts: 'Price targets', checklist: 'Product checklist', research: 'Company research', 'stock-chart': 'Price history', 'us-filings': 'U.S. issuer filings', explore: 'Markets', invest: 'Invest', broker: 'Investing account', practice: 'Practice', compare: 'Compare', 'exchange-rates': 'Exchange rates', providers: 'Providers', operations: 'Launch checks', help: 'Help centre', account: 'Account' }[view] || 'Overview';
  const breadcrumb = document.getElementById('breadcrumbPage');
  if (breadcrumb) breadcrumb.textContent = name;
  const accountButton = document.querySelector('.top-actions [data-action="account"]');
  if (accountButton) accountButton.textContent = isAdmin ? 'Admin account' : model.user ? 'My account' : 'Sign in';
  const signup = document.querySelector('.top-actions [data-action="signup"]');
  if (signup) signup.hidden = Boolean(model.user);
  const checklist = document.querySelector('[data-admin-checklist]');
  if (checklist) checklist.hidden = !isAdmin;
}

function marketInstrumentId(asset) {
  return asset.assetId || `${asset.assetClass}:${asset.symbol || asset.sourceId || '—'}`;
}

function usePrivateMarket() {
  return isAdmin && location.hostname === marketPreviewHost && session()?.user?.id === model.user?.id;
}

async function marketRequest(params) {
  if (!usePrivateMarket()) return fetch('/api/mystocks-market?' + params);
  const privateParams = new URLSearchParams(params);
  privateParams.set('scope', 'admin-preview');
  return fetch('/api/mystocks-market?' + privateParams, { headers: await adminHeaders(), cache: 'no-store' });
}

function marketScreen() {
  const assetLabel = { STOCK: 'Stocks', ETF: 'ETFs', BOND: 'Bonds', FUND: 'Funds' }[model.marketClass] || 'All investments';
  const bondView = model.marketClass === 'BOND';
  const listed = model.marketExchange ? model.assets.filter(asset => String(asset.exchange || '').toUpperCase().includes(model.marketExchange)) : model.assets;
  const rows = listed.map(asset => {
    const symbol = asset.symbol || asset.assetId || asset.sourceId || '—';
    const quote = quoteForListing(model.quotes, asset) || {};
    const { price: px, percent: pct } = quoteValues(quote);
    const date = quoteDate(quote);
    const freshness = [date, quote.stale === true || quote.dataQuality?.stale === true ? 'Stale' : ''].filter(Boolean).join(' · ');
    const id = marketInstrumentId(asset);
    const bond = asset.bondPricing;
    const priceText = bond
      ? (bond.price === null ? '—' : money(bond.price, asset.currency) + '<small>Provider catalogue price</small>')
      : px === null ? '—' : money(px, asset.currency || 'USD') + (freshness ? `<small>${esc(freshness)}</small>` : '');
    const detail = bond
      ? [bond.couponRate === null ? '' : `${bond.couponRate.toFixed(2)}% coupon`, bond.maturity].filter(Boolean).join(' · ')
      : signedPercent(pct);
    const research = usePrivateMarket() ? researchListingSymbol(asset) : null;
    return `<tr><td>${stockBadge(symbol, asset.logoUrl, esc)}${research ? `<button class="investor-text-button market-research-link" type="button" data-view="stock-chart" data-company-listing="${esc(research)}" aria-label="Price history for ${esc(asset.name || symbol)}">${esc(symbol)}</button>` : `<strong>${esc(symbol)}</strong>`}<small>${esc(asset.name || 'Market-listed investment')}</small></td><td>${esc(asset.assetClass || '—')}</td><td>${esc(asset.exchange || asset.exchangeMic || '—')}</td><td>${esc(asset.currency || '—')}</td><td>${priceText}</td><td>${detail || '—'}</td><td><span class="${asset.tradable ? 'market-tradable' : 'quote-waiting'}">${asset.tradable ? 'Provider eligible' : esc(asset.status || 'Listed')}</span></td><td><button class="market-save ${model.watchlist.has(id) ? 'saved' : ''}" data-action="save" data-id="${esc(id)}">${model.watchlist.has(id) ? '✓ Saved' : '＋ Save'}</button></td></tr>`;
  }).join('');
  const status = model.marketLoading ? '<div class="market-state"><span class="market-loader"></span><strong>Loading approved market data…</strong></div>' : model.marketError ? `<div class="k-empty"><svg viewBox="0 0 120 90" aria-hidden="true"><rect x="6" y="10" width="108" height="70" rx="14" fill="#e6f1fb"/><path d="M18 64l20-18 16 10 22-24 26 16" fill="none" stroke="#0a2472" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="102" cy="48" r="7" fill="#ffba08"/></svg><strong>Live prices are coming soon</strong><p>Practise with US$10,000 of practice money while you wait.</p><div class="k-hero-actions"><button class="k-btn k-btn-gold" type="button" data-view="practice">Try practice</button><button class="k-btn k-btn-line" type="button" data-workspace="refresh-market">Refresh</button></div></div>` : !model.assets.length ? '<div class="market-state"><strong>No investments match this search.</strong><p>Adjust your search or select another asset class.</p></div>' : '';
  return `<section class="investor-page market-page"><header class="k-pulse-head"><div><h1 class="k-title">Markets</h1><p class="k-sub">Market prices · 15 min delay</p></div><div class="market-header-actions"><button class="investor-quiet" type="button" data-view="compare">Compare</button><button class="investor-quiet" type="button" data-view="exchange-rates">Rates</button>${isAdmin ? '<button class="investor-quiet" data-view="providers">US prices · Alpaca</button>' : ''}</div></header>${model.marketExchange ? `<p class="k-filter">Showing ${esc(model.marketExchange)} only · <button class="investor-text-button" type="button" data-workspace="market-all">Show all markets</button></p>` : ''}<div class="market-tools"><div class="market-class-list"><button class="market-class ${!model.marketClass ? 'active' : ''}" data-workspace="market-class" data-class="">All investments</button><button class="market-class ${model.marketClass === 'STOCK' ? 'active' : ''}" data-workspace="market-class" data-class="STOCK">Stocks</button><button class="market-class ${model.marketClass === 'ETF' ? 'active' : ''}" data-workspace="market-class" data-class="ETF">ETFs</button><button class="market-class ${model.marketClass === 'BOND' ? 'active' : ''}" data-workspace="market-class" data-class="BOND">Bonds</button><button class="market-class ${model.marketClass === 'FUND' ? 'active' : ''}" data-workspace="market-class" data-class="FUND">Funds</button></div><label class="market-search"><span>⌕</span><input id="marketSearch" type="search" value="${esc(model.marketQuery)}" placeholder="Search name, symbol or exchange"></label></div><section class="investor-panel market-table-panel"><div class="investor-panel-head"><div><span class="investor-kicker">${esc(assetLabel.toUpperCase())} · MARKET DIRECTORY</span><h2>Investment catalogue</h2></div><button class="investor-text-button" data-workspace="refresh-market">Refresh ↻</button></div>${status}${model.assets.length ? `<div class="investor-table-wrap"><table class="investor-table market-table"><thead><tr><th>Instrument</th><th>Class</th><th>Exchange</th><th>Currency</th><th>${bondView ? 'Price per unit' : 'Price'}</th><th>${bondView ? 'Coupon · Maturity' : 'Session %'}</th><th>Availability</th><th>Watchlist</th></tr></thead><tbody>${rows}</tbody></table></div><div class="market-table-footer"><span>${model.assets.length} verified listings · prices sourced from MyStocks Africa</span>${model.marketHasMore ? '<button class="investor-quiet" data-workspace="market-more">Load more</button>' : ''}</div>` : ''}</section><p class="k-foot">${bondView ? 'Bond prices are the broker’s catalogue values.' : 'Prices from MyStocks, 15 minutes delayed.'}</p></section>`;
}

function compareScreen() {
  const selected = model.assets.filter(asset => model.compare.has(asset.assetId || `${asset.assetClass}:${asset.symbol}`));
  const values = selected.map(asset => {
    const symbol = String(asset.symbol || asset.assetId || '').toUpperCase();
    const quote = quoteForListing(model.quotes, asset) || {};
    const { price: last, percent: pct } = quoteValues(quote);
    return `<article class="compare-asset-card"><button class="compare-remove" data-workspace="toggle-compare" data-id="${esc(asset.assetId || `${asset.assetClass}:${asset.symbol}`)}" aria-label="Remove ${esc(symbol)}">×</button><span class="investor-kicker">${esc(asset.assetClass || 'ASSET')} · ${esc(asset.exchange || 'EXCHANGE')}</span><h3>${esc(symbol)}</h3><p>${esc(asset.name || 'Market-listed investment')}</p><div class="compare-price">${last == null ? 'Price unavailable' : money(last, asset.currency || 'USD')}</div><div class="compare-quote-line"><span>Session performance</span><strong class="${pct == null ? '' : pct >= 0 ? 'positive' : 'negative'}">${pct == null ? '—' : `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`}</strong></div><div class="compare-quote-line"><span>Currency</span><strong>${esc(asset.currency || '—')}</strong></div><div class="compare-quote-line"><span>Market access</span><strong>${asset.tradable ? 'Provider eligible' : esc(asset.status || 'Listed')}</strong></div></article>`;
  }).join('');
  const options = model.assets.map(asset => { const id = asset.assetId || `${asset.assetClass}:${asset.symbol}`; return `<label class="compare-picker-row"><input type="checkbox" data-workspace="toggle-compare" data-id="${esc(id)}" ${model.compare.has(id) ? 'checked' : ''}><span><strong>${esc(asset.symbol || '—')}</strong><small>${esc(asset.name || asset.assetClass || '')} · ${esc(asset.exchange || '—')}</small></span><b>${esc(asset.assetClass || '—')}</b></label>`; }).join('');
  const status = model.marketError ? `<div class="market-state market-unavailable"><span>◎</span><div><strong>MyStocks Africa market data</strong><p>${esc(model.marketError)}</p></div><button class="investor-quiet" data-workspace="refresh-market">Refresh data</button></div>` : '';
  return `<section class="investor-page compare-market-page"><header class="market-intro"><div><span class="investor-kicker">MARKET DATA · SIDE BY SIDE</span><h1>Compare</h1><p>Line up investments side by side.</p></div><span class="compare-selected-count">${selected.length} SELECTED</span></header><p class="k-filter">Prices from MyStocks Africa · 15 min delay</p><div class="compare-market-grid"><section class="investor-panel compare-picker"><div class="investor-panel-head"><div><span class="investor-kicker">MARKET DIRECTORY</span><h2>Select instruments</h2></div></div><div class="market-class-list"><button class="market-class ${!model.marketClass?'active':''}" data-workspace="market-class" data-class="">All</button><button class="market-class ${model.marketClass==='STOCK'?'active':''}" data-workspace="market-class" data-class="STOCK">Stocks</button><button class="market-class ${model.marketClass==='ETF'?'active':''}" data-workspace="market-class" data-class="ETF">ETFs</button><button class="market-class ${model.marketClass==='BOND'?'active':''}" data-workspace="market-class" data-class="BOND">Bonds</button></div><label class="market-search compare-search"><span>⌕</span><input id="marketSearch" type="search" value="${esc(model.marketQuery)}" placeholder="Find a stock, ETF or bond"></label>${status}${model.marketLoading ? '<div class="market-state"><span class="market-loader"></span><strong>Loading verified listings…</strong></div>' : options || '<div class="market-state"><strong>No market records found.</strong></div>'}</section><section class="investor-panel compare-results"><div class="investor-panel-head"><div><span class="investor-kicker">MARKET COMPARISON</span><h2>Selected investments</h2></div></div>${values ? `<div class="compare-asset-grid">${values}</div>` : `<div class="investor-empty"><div><strong>Select investments from the market directory</strong><p>Prices, percentage change, currency and exchange availability will appear for each item.</p></div></div>`}</section></div><p class="investor-disclaimer">Market data provided by MyStocks Africa. Quotes are 15 minutes delayed. Product eligibility and trade execution are confirmed by the licensed investment provider.</p></section>`;
}

function renderMarketResult() {
  if (['overview', 'explore', 'compare'].includes(model.view)) {
    host.innerHTML = model.view === 'compare' ? compareScreen() : marketScreen();
  }
}

async function loadMarket({ append = false } = {}) {
  const request = ++marketVersion;
  model.marketLoading = true; model.marketError = '';
  if (!append) {
    model.marketCursor = '';
    model.quotes.clear();
  }
  renderMarketResult();
  const params = new URLSearchParams({ mode: model.marketClass === 'BOND' ? 'bonds' : 'assets', limit: '50' });
  if (model.marketClass && model.marketClass !== 'BOND') params.set('assetClass', model.marketClass);
  if (model.marketQuery) params.set('search', model.marketQuery);
  if (append && model.marketCursor) params.set('cursor', model.marketCursor);
  try {
    const response = await marketRequest(params);
    const payload = await response.json();
    if (request !== marketVersion) return;
    if (!response.ok) throw new Error(payload.error || 'Market data is temporarily unavailable.');
    const page = Array.isArray(payload.data) ? payload.data : [];
    model.assets = append ? [...model.assets, ...page] : page;
    model.marketCursor = payload.nextCursor || '';
    model.marketHasMore = Boolean(payload.hasMore && model.marketCursor);
    const symbols = [...new Set(page.filter(asset => ['STOCK', 'ETF'].includes(asset.assetClass))
      .map(asset => asset.symbol).filter(symbol => typeof symbol === 'string' && /^[A-Z0-9._:-]{1,32}$/i.test(symbol)))].slice(0, 50);
    if (symbols.length) {
      const quoteResponse = await marketRequest(new URLSearchParams({ mode: 'quotes', symbols: symbols.join(',') }));
      const quotePayload = await quoteResponse.json();
      if (request !== marketVersion) return;
      if (quoteResponse.ok && Array.isArray(quotePayload.data)) {
        for (const [key, quote] of indexMarketQuotes(quotePayload.data)) model.quotes.set(key, quote);
        if (quotePayload.marketData?.partial) model.marketError = 'Some quotes are temporarily unavailable.';
      } else {
        model.marketError = 'Quotes are temporarily unavailable. Refresh data to try again.';
      }
    }
  } catch (error) {
    if (request !== marketVersion) return;
    model.marketError = error.message;
    if (!append) model.assets = [];
  }
  model.marketLoading = false;
  renderMarketResult();
}

function accountScreen(message = '') {
  return `<section class="investor-page"><div class="investor-intro"><h1>Welcome to <em>Kete</em></h1><p>Sign in or create a free account.</p></div><div class="investor-auth-grid"><div class="investor-auth-card"><div class="investor-auth-tabs"><button class="investor-tab active" type="button" data-auth-mode="signin">Sign in</button><button class="investor-tab" type="button" data-auth-mode="signup">Create account</button></div>${message ? `<div class="investor-message" role="status">${esc(message)}</div>` : ''}<form id="investorAuthForm"><input type="hidden" name="mode" value="signin"><label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label><label>Password<input name="password" type="password" minlength="8" autocomplete="current-password" required placeholder="At least 8 characters"></label><label class="investor-name-field" hidden>Your name<input name="display_name" autocomplete="name" placeholder="Full name"></label><button class="investor-primary" type="submit">Sign in securely <span>↗</span></button>${passkeysAvailable ? '<button class="investor-quiet passkey-signin" type="submit" value="passkey" formnovalidate>Sign in with a passkey</button>' : ''}<button class="investor-recovery-link" type="button" data-workspace="recover">Forgot your password?</button><button class="investor-recovery-link" type="button" data-workspace="confirmation">Resend confirmation email</button></form></div><div class="investor-assurance"><span class="assurance-mark">K</span><div><strong>Private to you</strong><p>Only you can see your records.</p></div><div><strong>Your money stays with the broker</strong><p>Kete never holds it.</p></div><div><strong>Real prices only</strong><p>Every price shows its source and time.</p></div></div></div></section>`;
}

function summarizeTrades() {
  return summarizeRecordedTrades(model.transactions);
}

async function loadPortfolioQuotes() {
  const version = navigationVersion;
  const positions = summarizeTrades().open;
  const symbols = [...new Set(positions.map(position => position.symbol.trim().toUpperCase()))]
    .filter(symbol => /^[A-Z0-9._:-]{1,32}$/.test(symbol));
  const quotes = [];
  let message = '';
  try {
    for (let offset = 0; offset < symbols.length && version === navigationVersion; offset += 50) {
      const params = new URLSearchParams({ mode: 'quotes', symbols: symbols.slice(offset, offset + 50).join(',') });
      const response = await marketRequest(params);
      if (!response.ok) {
        message = response.status === 403 ? 'Live prices are coming soon.' : 'Prices could not be refreshed. Pull down to try again.';
        break;
      }
      const data = await response.json();
      const rows = [data.quotes, data.data?.quotes, data.stocks, data.data, data].find(Array.isArray) || [];
      quotes.push(...rows);
    }
  } catch { message = 'Portfolio prices could not be refreshed.'; }
  if (version === navigationVersion) {
    model.portfolioQuotes = quotes;
    model.portfolioQuoteError = message;
  }
}

function moneySummary(values) {
  const entries = Object.entries(values || {}).filter(([, value]) => Math.abs(value) > 0.000001);
  if (!entries.length) return money(0, model.profile?.preferred_currency || 'USD');
  if (entries.length === 1) return money(entries[0][1], entries[0][0]);
  return `<span class="investor-money-stack">${entries.map(([currency, value]) => `<span>${money(value, currency)}</span>`).join('')}</span>`;
}

function signedMoney(value, currency) {
  if (value === null) return '—';
  const direction = value === 0 ? '' : value > 0 ? 'positive' : 'negative';
  return `<span class="${direction}">${value > 0 ? '+' : ''}${money(value, currency)}</span>`;
}

function signedPercent(value) {
  if (value === null) return '—';
  const direction = value === 0 ? '' : value > 0 ? 'positive' : 'negative';
  return `<span class="${direction}">${value > 0 ? '+' : ''}${value.toFixed(2)}%</span>`;
}

function portfolioPerformance(currencies, incomplete) {
  if (!currencies.length) return '';
  const totals = currencies.map(row => `<tr><th scope="row">${esc(row.currency)}</th>
    <td>${row.marketValue === null ? '—' : money(row.marketValue, row.currency)}</td>
    <td>${signedMoney(row.sessionResult, row.currency)}${row.sessionPct === null ? '' : '<small>' + signedPercent(row.sessionPct) + '</small>'}</td>
    <td>${incomplete.has(row.currency) ? 'Needs earlier trade records' : signedMoney(row.overallResult, row.currency)}</td>
    <td>${row.priced} of ${row.count}</td></tr>`).join('');
  const assetLabels = { stock: 'Stocks', etf: 'ETFs', bond: 'Bonds', debenture: 'Debentures' };
  const allocation = currencies.filter(row => row.count).map(row => `<section>
    <h3>${esc(row.currency)} · ${row.allocationBasis}</h3>
    ${row.allocation.length ? row.allocation.map(({ asset, pct }) => {
      const name = esc(assetLabels[asset] || asset);
      return `<div class="portfolio-allocation-row"><strong>${name}</strong>
        <progress value="${pct}" max="100" aria-label="${name}"></progress><span>${pct.toFixed(1)}%</span></div>`;
    }).join('') : '<p>Add holdings with a recorded cost or available market price to calculate allocation.</p>'}
    </section>`).join('');
  return `<section class="investor-panel portfolio-totals">
    <div class="investor-panel-head"><h2>Portfolio value and returns</h2></div>
    <div class="investor-table-wrap"><table class="investor-table"><thead><tr>
      <th scope="col">Currency</th><th scope="col">Holdings value</th><th scope="col">Session movement</th>
      <th scope="col">Overall profit / loss</th><th scope="col">Holdings priced</th>
    </tr></thead><tbody>${totals}</tbody></table></div>
    <p>Session movement applies the change from the prior close to your open units. Overall profit or loss combines realized and unrealized results after recorded trade fees, before investment income and tax.</p>
    ${allocation ? `<div class="investor-panel-head"><h2>Asset allocation</h2></div><div class="portfolio-allocations">${allocation}</div>` : ''}
  </section>`;
}

function recordedPerformance(summary) {
  if (!summary.realizedPeriods.length) return '';
  const rows = summary.realizedPeriods.map(({ period, currency, profit }) => `<tr>
    <th scope="row">${esc(period)}</th><td>${esc(currency)}</td>
    <td>${summary.incomplete.has(currency) ? 'Needs earlier trade records' : signedMoney(profit, currency)}</td></tr>`).join('');
  return `<details class="planning-timeline">
    <summary>Realized results by month</summary>
    <div class="investor-table-wrap"><table class="investor-table">
      <thead><tr><th scope="col">Month</th><th scope="col">Currency</th><th scope="col">Profit / loss</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
  </details>`;
}

function renderPortfolio() {
  const kept = model.view === 'portfolio' ? captureInputs(host) : null;
  host.innerHTML = portfolioScreen();
  const plans = host.querySelector('[data-model-plans]');
  if (plans) mountModelPlans(plans, { holdings: model.portfolioHoldings || [], riskBand: model.riskBand, goals: model.goals || [], escape: esc, money, contribution: contributionMarkup, currencyOptions: planningCurrencies, preferredCurrency: model.profile?.preferred_currency });
  const statement = host.querySelector('[data-statement]');
  if (statement) mountStatement(statement, {
    trades: model.transactions, holder: model.profile?.display_name || '', escape: esc, money,
    download: (filename, text) => {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      const link = Object.assign(document.createElement('a'), { href: url, download: filename });
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    print: () => {
      document.body.classList.add('printing-statement');
      window.addEventListener('afterprint', () => document.body.classList.remove('printing-statement'), { once: true });
      window.print();
    }
  });
  const limits = host.querySelector('[data-risk-limits]');
  if (limits) mountRiskLimits(limits, {
    state: { limits: model.riskLimits, unavailable: model.riskLimitsUnavailable, loadError: model.riskLimitsError, riskBand: model.riskBand },
    holdings: model.portfolioHoldings || [], escape: esc, onChange: renderPortfolio,
    save: async values => {
      const rows = await db(model.riskLimits ? `investor_risk_limits?user_id=eq.${encodeURIComponent(model.user.id)}&select=${riskLimitFields}` : `investor_risk_limits?select=${riskLimitFields}`,
        { method: model.riskLimits ? 'PATCH' : 'POST', body: values, prefer: 'return=representation' });
      if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Your limits could not be saved. Refresh the page and try again.');
      model.riskLimits = rows[0];
    },
    remove: async () => {
      await db(`investor_risk_limits?user_id=eq.${encodeURIComponent(model.user.id)}`, { method: 'DELETE' });
      model.riskLimits = null;
      model.confirmTradeId = null;
      model.showAllTrades = false;
      model.goals = [];
    }
  });
  if (kept) restoreInputs(host, kept, { onShown: key => { if (key === 'statement') host.querySelector('.statement-form')?.requestSubmit(); } });
}

function portfolioScreen() {
  const summary = summarizeTrades();
  const { holdings, currencies } = valueHoldings(summary.open, summary.realized, model.portfolioQuotes);
  const rows = holdings.map(position => {
    const { quote, price, marketValue, gain, gainPct, sessionPct, currency } = position;
    const asOf = quote ? quoteDate(quote) : '';
    const stale = quote?.stale === true || quote?.dataQuality?.stale === true;
    const priceLabel = [stale ? 'Stale quote' : 'Delayed quote', asOf].filter(Boolean).join(' · ');
    return `<tr><td><strong>${esc(position.symbol)}</strong><small>${esc(position.name)} · ${esc(position.exchange)}</small></td>
      <td>${esc(position.asset.toUpperCase())}</td><td>${Number(position.units.toFixed(8)).toLocaleString(undefined, { maximumFractionDigits: 8 })}</td>
      <td>${money(position.averageCost, currency)}</td><td>${money(position.cost, currency)}</td>
      <td>${price === null ? '<span class="quote-waiting">Quote unavailable</span>' : money(price, currency) + '<small>' + esc(priceLabel) + '</small>'}</td>
      <td>${signedPercent(sessionPct)}</td><td>${marketValue === null ? '—' : money(marketValue, currency)}</td>
      <td>${signedMoney(gain, currency)}${gainPct === null ? '' : '<small>' + signedPercent(gainPct) + '</small>'}</td></tr>`;
  }).join('');
  const tradeAction = trade => model.confirmTradeId === trade.id
    ? `<span class="trade-delete-confirm">Delete this record? <button class="investor-text-button" type="button" data-workspace="trade-delete-confirm" data-id="${esc(trade.id)}">Delete</button> <button class="investor-text-button" type="button" data-workspace="trade-delete-cancel">Keep</button></span>`
    : `<button class="investor-text-button" type="button" data-workspace="trade-delete-ask" data-id="${esc(trade.id)}" aria-label="Delete ${esc(trade.side)} record for ${esc(trade.symbol)} on ${esc(new Date(trade.executed_at).toLocaleDateString())}">Delete</button>`;
  const shownTrades = model.showAllTrades ? model.transactions : model.transactions.slice(0, 8);
  const recent = shownTrades.map(trade => `<tr><td>${new Date(trade.executed_at).toLocaleDateString()}</td><td><strong>${esc(trade.symbol)}</strong><small>${esc(trade.instrument_name)} · ${esc(trade.exchange || 'Unknown')}</small></td><td><span class="trade-side ${esc(trade.side)}">${esc(trade.side.toUpperCase())}</span></td><td>${Number(trade.units).toLocaleString()}</td><td>${money(Number(trade.units) * Number(trade.unit_price), trade.currency.trim())}</td><td>${money(trade.trade_fees, trade.currency.trim())}</td><td>${tradeAction(trade)}</td></tr>`).join('')
    + (model.transactions.length > 8 ? `<tr><td colspan="7"><button class="investor-text-button" type="button" data-workspace="trade-show-all">${model.showAllTrades ? 'Show the latest 8 records' : `Show all ${model.transactions.length} records`}</button></td></tr>` : '');
  const costBasis = moneySummary(summary.invested);
  const realized = summary.incomplete.size ? 'Needs earlier trade records' : moneySummary(Object.fromEntries(summary.realized));
  const ccyLabel = summary.currencies.length === 1 ? summary.currencies[0] : summary.currencies.length ? 'MULTI-CURRENCY' : (model.profile?.preferred_currency || 'NGN');
  const performance = limitAlertMarkup(holdings, model.riskLimits, { escape: esc }) + portfolioPerformance(currencies, summary.incomplete) + portfolioHealthPanel(holdings, { riskBand: model.riskBand, riskBandError: model.riskBandError, escape: esc, afterChecks: item => planReviewMarkup(planReviewLink(holdings, model.riskBand, item.currency, item.checks), { escape: esc }) }) + '<div data-model-plans></div><div data-risk-limits></div>'
    + taxLotsMarkup(model.transactions, { prices: new Map(holdings.filter(row => row.price !== null).map(row => [row.instrument_id + ':' + row.currency, row.price])), escape: esc, money });
  model.portfolioHoldings = holdings;
  const history = recordedPerformance(summary);
  return `<section class="investor-page"><header class="investor-heading"><div><span class="investor-kicker">MY KETE · ${esc(ccyLabel)}</span><h1>Hello${model.profile?.display_name ? `, ${esc(model.profile.display_name.split(' ')[0])}` : ''}.</h1></div><div class="investor-heading-actions"><button class="investor-quiet" type="button" data-view="security">Account and security</button><button class="investor-quiet" data-workspace="logout">Sign out</button><button class="investor-primary investor-small" data-workspace="record">Record a trade <span>＋</span></button></div></header><div class="investor-data-notice"><span class="notice-pip"></span><div><strong>Prices · 15 min delay</strong><p>${model.portfolioQuoteError ? esc(model.portfolioQuoteError) : 'From MyStocks, with the time each price was seen.'}</p></div><button class="investor-quiet" data-workspace="refresh-quotes">Refresh prices</button></div><div class="investor-metrics"><article><span>OPEN COST BASIS</span><strong>${costBasis}</strong><small>What you paid</small></article><article><span>REALIZED PROFIT / LOSS</span><strong>${realized}</strong><small>From sales</small></article><article><span>OPEN POSITIONS</span><strong>${summary.open.length}</strong><small>Holdings</small></article><article><span>TRADE RECORDS</span><strong>${model.transactions.length}</strong><small>Saved</small></article></div>${performance}<div class="investor-grid"><section class="investor-panel investor-wide"><div class="investor-panel-head"><div><span class="investor-kicker">YOUR ASSETS</span><h2>Holdings</h2></div><button class="investor-text-button" data-workspace="record">Add trade +</button></div>${summary.open.length ? `<div class="investor-table-wrap"><table class="investor-table"><thead><tr><th>Instrument</th><th>Class</th><th>Units</th><th>Avg. cost / unit</th><th>Open cost basis</th><th>Market price</th><th>Session %</th><th>Market value</th><th>Unrealized P/L</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="investor-empty"><span>01</span><div><strong>Your portfolio starts with a recorded trade</strong><p>Add a buy from your broker to start tracking.</p></div><button class="investor-primary investor-small" data-workspace="record">Record first trade <span>↗</span></button></div>`}</section><section class="investor-panel"><div class="investor-panel-head"><div><span class="investor-kicker">REALIZED RESULTS</span><h2>Performance</h2></div></div><div class="investor-performance-value">${realized}</div><p class="investor-panel-copy">Gain or loss on what you have sold, after fees.</p><div class="investor-performance-rule"></div><div class="investor-fact"><span>Return calculation</span><strong>Sale proceeds − cost basis − sale fees</strong></div><div class="investor-fact"><span>Price source</span><strong>MyStocks Africa sandbox · 15 min delay</strong></div>${history}</section><section class="investor-panel investor-wide"><div class="investor-panel-head"><div><span class="investor-kicker">ACCOUNT ACTIVITY</span><h2>Trade history</h2></div><span class="investor-record-count">${model.transactions.length} RECORDS</span></div>${model.transactions.length ? `<div class="investor-table-wrap"><table class="investor-table investor-history"><thead><tr><th>Date</th><th>Instrument</th><th>Side</th><th>Units</th><th>Gross trade value</th><th>Recorded fees</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${recent}</tbody></table></div>` : `<div class="investor-empty compact"><div><strong>Trade history will appear here</strong><p>Your buys and sells show here.</p></div></div>`}</section><section class="investor-panel"><div class="investor-panel-head"><div><span class="investor-kicker">RESEARCH</span><h2>Watchlist</h2></div><button class="investor-text-button" data-view="watchlist">Manage watchlists</button></div>${model.watchlist.size ? `<div class="investor-watchlist">${[...model.watchlist].map(id => `<div><strong>${esc(id)}</strong><span>Saved to your account</span><button data-workspace="unwatch" data-id="${esc(id)}" aria-label="Remove ${esc(id)}">×</button></div>`).join('')}</div>` : `<div class="investor-empty compact"><div><strong>Your research, gathered</strong><p>Save stocks from Markets to follow them.</p></div></div>`}</section></div><div data-statement></div><p class="investor-disclaimer">Trades you add yourself are not checked by Kete. Your broker’s statement is the official record.</p></section>`;
}

async function lookupInstruments(params) {
  if (isAdmin) {
    try { return await sandboxRequest({ action: 'catalog', ...params }); }
    catch { /* An approved public catalogue can also supply listing details. */ }
  }
  const query = new URLSearchParams({ mode: 'assets', limit: '12', ...params });
  const res = await fetch('/api/mystocks-market?' + query);
  if (!res.ok) throw new Error('Search opens soon. You can add a trade from your broker below.');
  const data = await res.json();
  return { assets: Array.isArray(data.data) ? data.data : [], nextCursor: data.hasMore ? data.nextCursor : null };
}

function tradeDialog() {
  const backdrop = document.getElementById('modalBackdrop');
  const body = document.getElementById('modalBody');
  body.innerHTML = `<div class="investor-trade-modal"><h2 id="modalTitle">Record a completed trade</h2>
    <p>Find the investment from your broker confirmation, then enter the units and price you paid or received.</p>
    <div data-record-picker></div>
    <button class="investor-text-button" type="button" data-record-manual>Enter from broker confirmation</button>
    <form id="tradeRecordForm">
      <fieldset class="trade-form-grid trade-instrument-fields" data-record-fields hidden disabled>
        <legend>Trade details</legend>
        <label>Action<select name="side" required><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
        <label>Asset class<select name="asset_type" required><option value="stock">Stock</option>
          <option value="etf">ETF</option><option value="bond">Bond</option><option value="debenture">Debenture</option></select></label>
        <label>Ticker or instrument reference<input name="symbol" required maxlength="24"></label>
        <label>Exchange or market <span>(if on confirmation)</span><input name="exchange" maxlength="80"></label>
        <label>Currency<input name="currency" required minlength="3" maxlength="3" pattern="[A-Za-z]{3}" placeholder="NGN"></label>
        <label>Investment name<input name="instrument_name" required maxlength="160"></label>
        <label>Units<input name="units" type="number" min="0.00000001" step="any" required></label>
        <label>Price per unit<input name="unit_price" type="number" min="0" step="any" required></label>
        <label>Total trade fees <span>(optional)</span><input name="trade_fees" type="number" min="0" step="0.00000001" placeholder="0"></label>
        <label>Trade date<input name="executed_at" type="date" required value="${new Date().toLocaleDateString('en-CA')}"></label>
        <label class="trade-form-wide">Note <span>(optional)</span><textarea name="note" maxlength="500" rows="2"></textarea></label>
      </fieldset>
      <div class="trade-form-actions"><button class="investor-quiet" type="button" data-workspace="close-modal">Cancel</button>
        <button class="investor-primary" type="submit" disabled>Save trade record <span>↗</span></button></div>
    </form></div>`;
  backdrop.hidden = false;
  const form = body.querySelector('#tradeRecordForm');
  const fields = form.querySelector('[data-record-fields]');
  const submit = form.querySelector('[type="submit"]');
  function showFields(item) {
    fields.hidden = false;
    fields.disabled = false;
    submit.disabled = false;
    form.elements.asset_type.value = item?.instrumentType === 'DEBENTURE' ? 'debenture' : item?.assetClass.toLowerCase() || 'stock';
    for (const [field, value] of Object.entries({
      symbol: item?.symbol, exchange: item?.exchange || item?.exchangeMic, currency: item?.currency,
      instrument_name: item ? item.name || item.symbol : ''
    })) {
      const input = form.elements[field];
      input.value = value || '';
      input.readOnly = Boolean(value);
    }
    form.elements[item ? 'units' : 'instrument_name'].focus();
  }
  body.querySelector('[data-record-manual]').addEventListener('click', () => showFields());
  mountInstrumentPicker(body.querySelector('[data-record-picker]'), { lookup: lookupInstruments, choose: showFields });
}

async function loadAccount() {
  const current = await refreshSession();
  if (model.user?.id !== current?.user?.id) clearPrivateMarket();
  if (!current?.access_token) {
    model.user = null;
    isAdmin = false;
    model.profile = null;
    model.transactions = [];
    model.portfolioQuotes = [];
    model.watchlist.clear();
    return;
  }
  if (model.user?.id !== current.user?.id) {
    model.profile = null;
    model.transactions = [];
    model.portfolioQuotes = [];
    model.watchlist.clear();
    model.riskBand = null;
    model.riskLimits = null;
    model.confirmTradeId = null;
    model.showAllTrades = false;
    model.goals = [];
    isAdmin = false;
  }
  model.user = current.user;
  void registerDevice().catch(() => {});
  const [profiles, transactions, watchlist, admin, risk, limits, goals] = await Promise.all([
    db(`profiles?user_id=eq.${encodeURIComponent(model.user.id)}&select=display_name,preferred_currency&limit=1`),
    db('portfolio_transactions?select=id,instrument_id,symbol,instrument_name,asset_type,exchange,side,units,unit_price,trade_fees,currency,executed_at,created_at,note&order=executed_at.desc,created_at.desc,id.desc'),
    db('watchlist_items?select=instrument_id&order=created_at.desc'),
    db('kete_admins?select=user_id&limit=1').catch(() => []),
    db('investor_risk_assessments?select=risk_band&order=created_at.desc,id.desc&limit=1').catch(() => null),
    db(`investor_risk_limits?select=${riskLimitFields}&limit=1`).catch(error => (missingTable(error) ? 'unavailable' : null)),
    db(`investor_goals?select=${goalFields}&order=target_date.asc,id.asc`).catch(() => [])
  ]);
  if (session()?.user?.id !== current.user?.id) return;
  if (isAdmin && admin.length !== 1) clearPrivateMarket();
  isAdmin = admin.length === 1;
  model.profile = profiles?.[0] || null;
  model.transactions = transactions || [];
  model.watchlist = new Set((watchlist || []).map(item => item.instrument_id));
  model.riskBand = risk?.[0]?.risk_band || null;
  model.riskBandError = risk === null;
  model.riskLimitsUnavailable = limits === 'unavailable';
  model.riskLimitsError = limits === null;
  model.riskLimits = Array.isArray(limits) ? limits[0] || null : null;
  model.goals = Array.isArray(goals) ? goals : [];
}

function clearPrivateMarket() {
  ++marketVersion;
  model.assets = [];
  model.quotes.clear();
  model.compare.clear();
  model.marketCursor = '';
  model.marketHasMore = false;
}

async function show(view = 'overview', authMode = 'signin', message = '') {
  const version = ++navigationVersion;
  model.view = view;
  const route = view === 'account' ? authMode : view;
  const query = ['research', 'stock-chart'].includes(view) && selectedCompany
    ? '?' + new URLSearchParams({ symbol: selectedCompany }) : '';
  history.replaceState(null, '', '#' + route + query);
  setActiveNavigation(view);
  if (view === 'account') {
    host.innerHTML = accountScreen(message);
    setAuthMode(authMode);
    window.scrollTo(0, 0);
    return;
  }
  const current = await refreshSession().catch(() => null);
  if (version !== navigationVersion) return;
  if (authenticatorEnabled && requiresSecondFactor(current?.user, current?.access_token)) {
    mountAuthenticatorChallenge(host, {
      factors: current.user.factors.filter(factor => factor.status === 'verified' && factor.factor_type === 'totp'),
      confirm: async (factorId, code) => {
        await useAuthenticator(code, factorId, () => version === navigationVersion);
        await show(view);
        toast('You are signed in to Kete.');
      },
      cancel: signOut
    });
    window.scrollTo(0, 0);
    return;
  }
  try { await loadAccount(); }
  catch (error) { toast(error.message); }
  if (version !== navigationVersion) return;
  if (inApp && websiteOnlyViews.has(view)) { await show('overview'); return; }
  if (view === 'overview') {
    if (!inApp && !model.user) {
      host.innerHTML = websiteHome();
      mountGrowthCalculator(host);
    } else {
      host.innerHTML = homeScreen({ signedIn: Boolean(model.user), name: model.profile?.display_name, escape: esc });
    }
    window.scrollTo(0, 0);
  } else if (view === 'checklist') {
    if (!model.user) {
      signInDestination = 'checklist';
      await show('account', 'signin', 'Sign in with your Kete administrator account to open the checklist.');
      return;
    }
    if (!isAdmin) {
      await show('providers');
      toast('The product checklist is available to Kete administrators.');
      return;
    }
    mountChecklistWorkspace(host, { loadChecklist: checklistRequest });
    window.scrollTo(0, 0);
  } else if (view === 'security') {
    if (!model.user) {
      signInDestination = 'security';
      await show('account', 'signin', 'Sign in to manage your account security.');
      return;
    }
    const userId = model.user.id;
    await registerDevice().catch(() => {});
    if (version !== navigationVersion) return;
    const recorded = (action, eventType) => async (...args) => {
      const result = await action(...args);
      await recordSecurityEvent(eventType);
      return result;
    };
    if (passkeysAvailable) mountPasskeyWorkspace(host, {
      list: () => managePasskeys(userId, auth => auth.passkey.list()),
      register: recorded(() => managePasskeys(userId, auth => auth.registerPasskey()), 'passkey_added'),
      remove: recorded(passkeyId => managePasskeys(userId, auth => auth.passkey.delete({ passkeyId })), 'passkey_removed'),
      escape: esc
    });
    else host.innerHTML = '<section class="investor-page"><header class="investor-heading"><div><span class="investor-kicker">YOUR KETE ACCOUNT</span><h1>Account security</h1></div><button class="investor-quiet" type="button" data-view="portfolio">Back to portfolio</button></header></section>';
    mountDeviceSecurity(host.firstElementChild, {
      escape: esc,
      deviceStatus: () => rpc('kete_session_device_status'),
      listSessions: () => rpc('kete_list_sessions'),
      listDevices: () => db('kete_devices?select=id,label,created_at,last_seen_at,verified_at,revoked_at&order=last_seen_at.desc'),
      listEvents: () => db(`kete_security_events?select=id,occurred_at,event_type,source,device_id,detail&user_id=eq.${encodeURIComponent(userId)}&order=id.desc&limit=50`),
      requestVerification: requestDeviceVerification,
      confirmCode: confirmDeviceCode,
      revokeSession: target => rpc('kete_revoke_session', { target }),
      revokeOtherSessions: () => rpc('kete_revoke_other_sessions'),
      revokeDevice: target => rpc('kete_revoke_device', { target }),
      signOut
    });
    if (authenticatorEnabled) mountAuthenticatorSettings(host.firstElementChild, {
      list: async () => (await managePasskeys(userId, auth => auth.mfa.listFactors())).totp,
      enroll: () => managePasskeys(userId, auth => auth.mfa.enroll({ factorType: 'totp', issuer: 'Kete Capital' })),
      verify: recorded((id, code) => useAuthenticator(code, id, () => version === navigationVersion), 'authenticator_added'),
      remove: recorded(factorId => managePasskeys(userId, auth => auth.mfa.unenroll({ factorId })), 'authenticator_removed')
    });
    mountAccountDeletion(host.firstElementChild, { deleteAccount });
    window.scrollTo(0, 0);
  } else if (view === 'verify') {
    if (!model.user) {
      signInDestination = 'verify';
      await show('account', 'signin', 'Sign in to check your identity verification request.');
      return;
    }
    mountVerificationWorkspace(host, { loadRequest: loadVerificationRequest, submitRequest: submitVerificationRequest });
    window.scrollTo(0, 0);
  } else if (view === 'exchange-rates') {
    mountFxWorkspace(host);
    window.scrollTo(0, 0);
  } else if (view === 'stock-chart') {
    if (!isAdmin || !selectedCompany) {
      await show('explore');
      return;
    }
    const asset = model.assets.find(item => String(item.symbol || '').toUpperCase() === selectedCompany) || {};
    const ticker = selectedCompany.split('.')[0];
    const hue = [...selectedCompany].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6;
    host.innerHTML = `<section class="investor-page k-stock">
      <header class="k-stock-head"><button class="k-back" type="button" data-view="explore" aria-label="Back to Markets">‹</button>
        ${stockBadge(selectedCompany, asset.logoUrl, esc, `k-stock-badge k-badge-${hue}`)}
        <div><h1>${esc(asset.name || ticker)}</h1><p class="k-sub">${esc([ticker, asset.exchange].filter(Boolean).join(' · '))}</p></div>
      </header>
      <div class="k-stock-price"><strong data-stock-price>—</strong><small data-stock-time>Loading price…</small></div>
      <div data-african-chart></div>
      <dl class="k-day" data-stock-day hidden></dl>
      <div class="k-risk" data-stock-risk hidden><span class="k-risk-meter"><i></i><i></i><i></i></span><div><strong data-stock-risk-label></strong><small>Based on how much the price moved in the period shown.</small></div></div>
      <section class="k-tabs-card">
        <div class="k-tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-stock-tab="about">About</button><button type="button" role="tab" aria-selected="false" data-stock-tab="book">Order book</button></div>
        <div data-stock-panel="about"><p data-stock-description>Loading company profile…</p><small>Company profile from MyStocks Africa</small></div>
        <div data-stock-panel="book" hidden>${(() => {
          const quote = quoteForListing(model.quotes, asset) || {};
          const bid = Number(quote.bid), ask = Number(quote.ask);
          return Number.isFinite(bid) && Number.isFinite(ask) && bid > 0 && ask > 0
            ? `<dl class="k-day k-book"><div><dt>Best buy price</dt><dd>${esc(money(bid, asset.currency || 'USD'))}</dd></div><div><dt>Best sell price</dt><dd>${esc(money(ask, asset.currency || 'USD'))}</dd></div></dl>`
            : `<div class="k-book-empty"><strong>No live order book yet</strong><p>African exchanges don’t share live buy and sell orders through our data provider. Kete will show them here when they do.</p></div>`;
        })()}</div>
      </section>
      ${inApp ? '' : `<button class="investor-quiet" type="button" data-view="research" data-company-listing="${esc(selectedCompany)}">Company research</button>`}
    </section>`;
    companyResearchRequest({ symbol: selectedCompany }).then(result => {
      if (!host.isConnected) return;
      const company = result?.company || {};
      const text = String(company.description || '').trim();
      const short = text.length > 320 ? text.slice(0, text.lastIndexOf(' ', 320)) + '…' : text;
      host.querySelector('[data-stock-description]').textContent = short || 'No company profile yet.';
      const name = host.querySelector('.k-stock-head h1');
      if (company.name && name) name.textContent = company.name;
      if (company.logoUrl && !host.querySelector('.k-stock-head .k-logo')) {
        host.querySelector('.k-stock-head .k-stock-badge')?.insertAdjacentHTML('beforeend', `<img class="k-logo" src="${esc(company.logoUrl)}" alt="" decoding="async">`);
      }
    }).catch(() => {
      if (host.isConnected) host.querySelector('[data-stock-description]').textContent = 'No company profile yet.';
    });
    host.querySelector('.k-tabs').addEventListener('click', event => {
      const tab = event.target.closest('[data-stock-tab]');
      if (!tab) return;
      for (const button of host.querySelectorAll('[data-stock-tab]')) button.setAttribute('aria-selected', String(button === tab));
      for (const panel of host.querySelectorAll('[data-stock-panel]')) panel.hidden = panel.dataset.stockPanel !== tab.dataset.stockTab;
    });
    const priceFormat = code => new Intl.NumberFormat('en', { style: 'currency', currency: code, maximumFractionDigits: 2 });
    const chart = mountChartWorkspace(host.querySelector('[data-african-chart]'), {
      requestHeaders: adminHeaders, source: 'mystocks',
      onHistory: ({ bars, currency, close, time }) => {
        host.querySelector('[data-stock-price]').textContent = priceFormat(currency).format(close);
        host.querySelector('[data-stock-time]').textContent = `MyStocks Africa · delayed · ${new Date(time).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
        const day = latestDay(bars);
        if (day) {
          const dayBox = host.querySelector('[data-stock-day]');
          const f = priceFormat(currency);
          dayBox.innerHTML = [['Open', day.open], ['High', day.high], ['Low', day.low], ['Close', day.close]]
            .map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(f.format(value))}</dd></div>`).join('')
            + `<p>${esc(new Date(day.day + 'T00:00:00Z').toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }))}</p>`;
          dayBox.hidden = false;
        }
        const risk = stockRisk(bars);
        const box = host.querySelector('[data-stock-risk]');
        box.hidden = false;
        box.dataset.level = risk.level || 'none';
        host.querySelector('[data-stock-risk-label]').textContent = risk.label;
      }
    });
    chart.selectInstrument({ symbol: selectedCompany });
    window.scrollTo(0, 0);
  } else if (view === 'research' || view === 'us-filings') {
    if (!isAdmin) {
      await show('providers');
      toast('Company research is available in the administrator workspace.');
      return;
    }
    if (view === 'us-filings') {
      mountSecResearch(host, { request: async parameters => {
        const response = await fetch('/api/sec-research?' + new URLSearchParams(parameters), {
          headers: await adminHeaders()
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || 'SEC issuer research could not be loaded.');
        return payload;
      } });
    } else {
      mountCompanyResearch(host, { request: companyResearchRequest, selectedSymbol: selectedCompany });
    }
    window.scrollTo(0, 0);
  } else if (view === 'learn') {
    mountLearnWorkspace(host);
    window.scrollTo(0, 0);
  } else if (view === 'help') {
    mountHelpCentre(host, { escape: esc, supportEmail: import.meta.env.VITE_SUPPORT_EMAIL || 'accounts@ketecapital.com' });
    window.scrollTo(0, 0);
  } else if (view === 'watchlist') {
    if (!model.user) {
      await show('account', 'signin', 'Sign in to manage your private watchlists.');
      return;
    }
    mountWatchlistWorkspace(host, {
      load: async () => {
        const [collections, items] = await Promise.all([
          db('watchlist_collections?select=id,name&order=name.asc,id.asc'),
          db('watchlist_items?select=instrument_id,instrument_name,instrument_symbol,instrument_exchange,collection_id,research_note,review_on&order=created_at.desc')
        ]);
        return { collections, items };
      },
      createCollection: name => changeAccountRow('watchlist_collections?select=id,name', 'POST', { name }),
      renameCollection: (id, name) => changeAccountRow(`watchlist_collections?id=eq.${encodeURIComponent(id)}&select=id,name`, 'PATCH', { name }),
      deleteCollection: id => changeAccountRow(`watchlist_collections?id=eq.${encodeURIComponent(id)}&select=id`, 'DELETE'),
      updateItem: (id, values) => changeAccountRow(`watchlist_items?instrument_id=eq.${encodeURIComponent(id)}&select=instrument_id`, 'PATCH', values),
      removeItem: id => changeAccountRow(`watchlist_items?instrument_id=eq.${encodeURIComponent(id)}&select=instrument_id`, 'DELETE')
    });
    window.scrollTo(0, 0);
  } else if (view === 'alerts') {
    if (!model.user) {
      signInDestination = 'alerts';
      await show('account', 'signin', 'Sign in to manage your private price targets.');
      return;
    }
    const fields = 'id,symbol,exchange,currency,direction,target_price,active';
    mountPriceAlertWorkspace(host, {
      load: async () => {
        const [targets, saved] = await Promise.all([
          db(`investor_price_targets?select=${fields}&order=created_at.desc,id.asc`),
          db('watchlist_items?select=instrument_id,instrument_name,instrument_symbol,instrument_exchange,instrument_currency&instrument_currency=not.is.null&order=instrument_name.asc')
        ]);
        const listings = saved.filter(item => /^[A-Z0-9][A-Z0-9._:-]{0,31}$/.test(item.instrument_symbol || '') && item.instrument_exchange);
        return { targets, listings };
      },
      create: values => changeAccountRow(`investor_price_targets?select=${fields}`, 'POST', values),
      toggle: (id, active) => changeAccountRow(`investor_price_targets?id=eq.${encodeURIComponent(id)}&select=id`, 'PATCH', { active }),
      remove: id => changeAccountRow(`investor_price_targets?id=eq.${encodeURIComponent(id)}&select=id`, 'DELETE'),
      readCalendar: usePrivateMarket() ? async hasListings => {
        if (!hasListings) return [[], []];
        const sources = await Promise.allSettled(['dividends', 'bonds'].map(async mode => {
          const response = await marketRequest(new URLSearchParams({ mode }));
          const payload = await response.json();
          if (!response.ok || !Array.isArray(payload.data)) throw new Error('Market calendar unavailable.');
          return payload.data;
        }));
        return sources.map(result => result.status === 'fulfilled' ? result.value : null);
      } : null,
      readQuotes: async symbols => {
        const requests = [];
        for (let offset = 0; offset < symbols.length; offset += 50) {
          requests.push((async () => {
            const params = new URLSearchParams({ mode: 'quotes', symbols: symbols.slice(offset, offset + 50).join(',') });
            const response = await marketRequest(params);
            const payload = await response.json();
            if (!response.ok || !Array.isArray(payload.data)) throw new Error(payload.error || 'Quotes could not be checked.');
            return payload.data;
          })());
        }
        return (await Promise.all(requests)).flat();
      }
    });
    window.scrollTo(0, 0);
  } else if (view === 'practice') {
    mountPracticeWorkspace(host, { signedIn: Boolean(model.user), request: practiceRequest, billing: billingRequest });
    window.scrollTo(0, 0);
  } else if (view === 'invest') {
    host.innerHTML = investScreen({ signedIn: Boolean(model.user), escape: esc });
    window.scrollTo(0, 0);
  } else if (view === 'broker') {
    mountInvestWorkspace(host, { signedIn: Boolean(model.user), request: brokerRequest });
    window.scrollTo(0, 0);
  } else if (view === 'providers') {
    mountProviderWorkspace(host, {
      isAdmin,
      signedIn: Boolean(model.user),
      sandbox: sandboxRequest,
      alpaca: alpacaPaperRequest,
      requestHeaders: adminHeaders,
      alpacaOrders: alpacaOrderRequest
    });
    window.scrollTo(0, 0);
  } else if (view === 'plan') {
    mountPlanningWorkspace(host, {
      signedIn: Boolean(model.user),
      preferredCurrency: model.profile?.preferred_currency,
      loadGoals: async () => {
        const rows = await db(`investor_goals?select=${goalFields}&order=target_date.asc,id.asc`);
        model.goals = Array.isArray(rows) ? rows : [];
        return rows;
      },
      saveGoal: (values, id) => changeAccountRow(id
        ? `investor_goals?id=eq.${encodeURIComponent(id)}&select=${goalFields}`
        : `investor_goals?select=${goalFields}`, id ? 'PATCH' : 'POST', values),
      deleteGoal: id => changeAccountRow(`investor_goals?id=eq.${encodeURIComponent(id)}&select=id`, 'DELETE'),
      loadRiskProfile: async () => {
        const rows = await db(`investor_risk_assessments?select=${riskProfileFields}&order=created_at.desc,id.desc&limit=1`);
        return rows[0] ?? null;
      },
      submitRiskProfile: async answers => {
        const row = await changeAccountRow(`investor_risk_assessments?select=${riskProfileFields}`, 'POST', answers);
        model.riskBand = row.risk_band;
        model.riskBandError = false;
        return row;
      }
    });
    window.scrollTo(0, 0);
  } else if (view === 'operations') {
    if (!model.user) {
      await show('account', 'signin', 'Sign in with an administrator account to open launch checks.');
      return;
    }
    if (!isAdmin) {
      await show('providers');
      return;
    }
    mountLaunchChecks(host, {
      loadChecks: () => db('provider_onboarding_checks?provider=eq.mystocks&select=check_key,status,evidence'),
      saveCheck: (checkKey, status, evidence) => db('provider_onboarding_checks?on_conflict=provider,check_key', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: {
          provider: 'mystocks', check_key: checkKey, status, evidence,
          updated_by: model.user.id, updated_at: new Date().toISOString()
        }
      })
    });
    mountSecurityAudit(host.querySelector('.investor-page'), {
      escape: esc,
      verifyChain: () => rpc('kete_verify_security_log'),
      recentEvents: () => db('kete_security_events?select=id,user_id,occurred_at,event_type,source,detail&order=id.desc&limit=25')
    });
    mountFraudQueue(host.querySelector('.investor-page'), {
      escape: esc,
      currentUserId: model.user.id,
      listCases: () => db('kete_fraud_cases?select=id,user_id,rule,severity,status,signals,opened_at,last_signal_at,reviewed_at,review_note&order=last_signal_at.desc&limit=50'),
      review: (caseId, decision, note) => rpc('kete_review_fraud_case', { case_id: caseId, decision, note: note || null })
    });
  } else if (view === 'portfolio' && model.user) {
    await loadPortfolioQuotes();
    if (version !== navigationVersion) return;
    renderPortfolio();
  }
  else if (view === 'portfolio') host.innerHTML = accountScreen('Sign in to open your private portfolio.');
  else { await loadMarket(); const compareCount = document.getElementById('compareCount'); if (compareCount) compareCount.textContent = model.compare.size; }
  setActiveNavigation(view);
}

async function signIn(form) {
  const values = new FormData(form);
  const email = String(values.get('email')).trim();
  const payload = await authRequest('token?grant_type=password', { email, password: values.get('password') });
  await finishSignIn(form, payload);
}

async function signInWithPasskey(form) {
  if (!passkeysAvailable) return;
  const auth = await createPasskeyAuth(supabaseUrl, supabaseKey);
  const payload = await passkeySignInSession(auth);
  await finishSignIn(form, payload);
}

async function finishSignIn(form, payload) {
  if (!form.isConnected) return;
  localStorage.setItem(sessionKey, JSON.stringify({ ...payload, expires_at: payload.expires_at || Math.floor(Date.now() / 1000) + (payload.expires_in || 3600) }));
  const destination = signInDestination;
  signInDestination = 'portfolio';
  await show(destination);
  if (!authenticatorEnabled || !requiresSecondFactor(payload.user, payload.access_token)) toast('You are signed in to Kete.');
}

async function signUp(form) {
  const values = new FormData(form);
  const email = String(values.get('email')).trim();
  const payload = await authRequest(`signup?redirect_to=${encodeURIComponent(location.origin)}`, {
    email, password: values.get('password'), data: { display_name: String(values.get('display_name') || '').trim() }
  });
  if (!form.isConnected) return;
  if (!payload.access_token) {
    showEmailConfirmation(email, 'Check your inbox and spam folder for your confirmation link.');
    return;
  }
  const current = { ...payload, expires_at: Math.floor(Date.now() / 1000) + (payload.expires_in || 3600) };
  localStorage.setItem(sessionKey, JSON.stringify(current));
  await fetch(`${supabaseUrl}/rest/v1/profiles`, { method: 'POST', headers: { apikey: supabaseKey, Authorization: `Bearer ${current.access_token}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: payload.user.id, display_name: values.get('display_name') || null, preferred_currency: 'NGN' }) });
  await show('overview'); toast('Your Kete investment account is ready.');
}

function showEmailConfirmation(email = '', message = '') {
  ++navigationVersion;
  model.view = 'account';
  history.replaceState(null, '', '#confirm-email');
  setActiveNavigation('account');
  host.innerHTML = `<section class="investor-page">
    <div class="investor-intro"><h1>Confirm your email</h1>
    <p>Use the link in your confirmation email, then sign in. You can request another link below.</p></div>
    <div class="investor-auth-card recovery-card">
      <p class="investor-message" data-confirmation-status role="status" aria-live="polite" ${message ? '' : 'hidden'}>${esc(message)}</p>
      <form id="confirmationRequestForm">
        <label>Email address<input name="email" type="email" autocomplete="email" required value="${esc(email)}"></label>
        <button class="investor-primary" type="submit">Resend confirmation email</button>
        <button class="investor-recovery-link" type="button" data-workspace="account">Back to sign in</button>
      </form>
    </div></section>`;
  host.querySelector('h1').tabIndex = -1;
  host.querySelector('h1').focus();
}

async function finishSignupConfirmation(token) {
  // Replace the fragment before making a request, and never persist a callback session.
  await show('account', 'signin', 'Checking your confirmation link…');
  const version = navigationVersion;
  const form = document.getElementById('investorAuthForm');
  const message = host.querySelector('.investor-message');
  const current = () => version === navigationVersion && form?.isConnected && form.elements.mode.value === 'signin';
  try {
    const email = await confirmedSignupEmail(token, async accessToken => {
      const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { apikey: supabaseKey, Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(8000)
      });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error('Confirmation verification is unavailable.');
      return response.json();
    });
    if (current()) {
      form.elements.email.value ||= email;
      message.textContent = 'Your email is confirmed. Sign in to continue.';
    }
  } catch {
    if (current()) message.textContent = 'We couldn’t verify this link. Sign in if you already confirmed your email, or request a fresh confirmation link.';
  }
}

function accountErrorMessage(error) {
  if (error.code === 'email_address_not_authorized') return 'Customer confirmation emails are unavailable on this preview. Try again when email delivery is active.';
  if (error.status === 429) return 'Too many requests. Wait a few minutes before trying again.';
  if (error instanceof TypeError) return 'Kete couldn’t connect. Check your connection and try again.';
  return error.message;
}

function showRecovery() {
  host.innerHTML = `<section class="investor-page"><div class="investor-intro"><span class="investor-kicker">ACCOUNT RECOVERY</span><h1>Reset your password.</h1><p>We’ll send a secure reset link to the email on your account.</p></div><div class="investor-auth-card recovery-card"><form id="recoveryRequestForm"><label>Email address<input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label><button class="investor-primary" type="submit">Send reset link <span>↗</span></button><button class="investor-recovery-link" type="button" data-workspace="account">Back to sign in</button></form></div></section>`;
}

function showPasswordUpdate() {
  host.innerHTML = `<section class="investor-page"><div class="investor-intro"><span class="investor-kicker">SECURE PASSWORD RESET</span><h1>Set a new password.</h1><p>Choose a strong password to secure your Kete account.</p></div><div class="investor-auth-card recovery-card"><form id="passwordUpdateForm"><label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="At least 8 characters"></label><button class="investor-primary" type="submit">Update password <span>↗</span></button></form></div></section>`;
}

async function saveTrade(form) {
  const version = navigationVersion;
  const values = new FormData(form);
  const trade = Object.fromEntries(values.entries());
  trade.user_id = model.user.id;
  trade.symbol = String(trade.symbol).trim().toUpperCase();
  trade.exchange = String(trade.exchange || 'Unknown').trim();
  trade.currency = String(trade.currency).trim().toUpperCase();
  trade.instrument_name = String(trade.instrument_name).trim();
  trade.instrument_id = `${trade.asset_type}:${trade.exchange.toUpperCase()}:${trade.symbol}`.toLowerCase();
  if (trade.instrument_id.length > 64) {
    const bytes = new TextEncoder().encode(trade.instrument_id);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    trade.instrument_id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  trade.units = Number(trade.units);
  trade.unit_price = Number(trade.unit_price);
  trade.trade_fees = Number(trade.trade_fees || 0);
  trade.executed_at = new Date(`${trade.executed_at}T12:00:00`).toISOString();
  if (trade.side === 'sell') {
    const eligible = model.transactions.filter(record => Date.parse(record.executed_at) <= Date.parse(trade.executed_at));
    const available = summarizeRecordedTrades(eligible).open.find(position =>
      position.instrument_id === trade.instrument_id && position.currency === trade.currency
    )?.units || 0;
    if (trade.units > available + 0.00000001) throw new Error(`You have ${available} recorded ${trade.symbol} units available to sell.`);
  }
  const inserted = await db('portfolio_transactions', { method: 'POST', body: trade, prefer: 'return=representation' });
  if (version !== navigationVersion) return;
  model.transactions.unshift(inserted[0]);
  model.transactions.sort((a, b) => new Date(b.executed_at) - new Date(a.executed_at));
  document.getElementById('modalBackdrop').hidden = true;
  renderPortfolio();
  toast(`${trade.side === 'buy' ? 'Buy' : 'Sell'} trade saved to your portfolio history.`);
  await loadPortfolioQuotes();
  if (version === navigationVersion) renderPortfolio();
}

async function handleClick(event) {
  const authButton = event.target.closest('[data-action="account"]');
  const nav = event.target.closest('[data-view="overview"], [data-view="portfolio"], [data-view="invest"], [data-view="broker"], [data-view="practice"], [data-view="verify"], [data-view="security"], [data-view="plan"], [data-view="learn"], [data-view="watchlist"], [data-view="alerts"], [data-view="checklist"], [data-view="research"], [data-view="stock-chart"], [data-view="us-filings"], [data-view="explore"], [data-view="exchange-rates"], [data-view="compare"], [data-view="providers"], [data-view="help"], .brand[href="#overview"]');
  const action = event.target.closest('[data-workspace]');
  const saved = event.target.closest('[data-action="save"]');
  const signupButton = event.target.closest('[data-action="signup"]');
  if (authButton || signupButton) {
    event.preventDefault();
    event.stopImmediatePropagation();
    await show(model.user ? (isAdmin ? 'providers' : 'portfolio') : 'account', signupButton ? 'signup' : 'signin');
    return;
  }
  if (nav) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (['research', 'stock-chart'].includes(nav.dataset.view)) selectedCompany = companyResearchSymbol(nav.dataset.companyListing);
    if (nav.dataset.view === 'explore') model.marketExchange = nav.dataset.marketExchange || '';
    await show(nav.dataset.view || 'overview');
    return;
  }
  if (saved && (model.user || saved.classList.contains('market-save'))) {
    event.preventDefault(); event.stopImmediatePropagation();
    if (!model.user) {
      await show('account', 'signin', 'Sign in to save investments to your private watchlist.');
      return;
    }
    const id = saved.dataset.id;
    try {
      if (model.watchlist.has(id)) { await db(`watchlist_items?user_id=eq.${encodeURIComponent(model.user.id)}&instrument_id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); model.watchlist.delete(id); toast(`${id.toUpperCase()} removed from your watchlist.`); }
      else {
        const instrument = model.assets.find(asset => marketInstrumentId(asset) === id);
        const body = { user_id: model.user.id, instrument_id: id };
        if (instrument) {
          body.instrument_name = String(instrument.name || '').slice(0, 160) || null;
          body.instrument_symbol = String(instrument.symbol || '').slice(0, 40) || null;
          body.instrument_exchange = String(instrument.exchange || instrument.exchangeMic || '').slice(0, 40) || null;
          if (/^[A-Z]{3}$/.test(instrument.currency || '')) body.instrument_currency = instrument.currency;
        }
        await db('watchlist_items', { method: 'POST', body, prefer: 'resolution=ignore-duplicates' });
        model.watchlist.add(id);
        toast('Investment saved. Manage it in Watchlists.');
      }
      saved.classList.toggle('saved', model.watchlist.has(id)); saved.textContent = model.watchlist.has(id) ? '✓ Saved' : '＋ Save';
    } catch (error) { toast(error.message); }
    return;
  }
  if (!action) return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (action.dataset.workspace === 'record') tradeDialog();
  if (action.dataset.workspace === 'recover') showRecovery();
  if (action.dataset.workspace === 'confirmation') {
    const address = document.getElementById('investorAuthForm')?.elements.email.value;
    showEmailConfirmation(address || '');
  }
  if (action.dataset.workspace === 'account') await show('account');
  if (action.dataset.workspace === 'market-class') { model.marketClass = action.dataset.class; await loadMarket(); }
  if (action.dataset.workspace === 'market-all') { model.marketExchange = ''; renderMarketResult(); }
  if (action.dataset.workspace === 'refresh-market') await loadMarket();
  if (action.dataset.workspace === 'refresh-quotes') {
    const version = navigationVersion;
    action.disabled = true;
    await loadPortfolioQuotes();
    if (version === navigationVersion) renderPortfolio();
  }
  if (action.dataset.workspace === 'market-more') await loadMarket({ append: true });
  if (action.dataset.workspace === 'toggle-compare') {
    if (model.compare.has(action.dataset.id)) model.compare.delete(action.dataset.id); else if (model.compare.size < 4) model.compare.add(action.dataset.id); else toast('Compare up to four investments at a time.');
    const compareCount = document.getElementById('compareCount'); if (compareCount) compareCount.textContent = model.compare.size;
    renderMarketResult();
  }
  if (action.dataset.workspace === 'buy') {
    const backdrop = document.getElementById('modalBackdrop');
    document.getElementById('modalBody').innerHTML = `<div class="investor-trade-modal"><span class="investor-kicker">PROVIDER ORDER ROUTE</span><h2 id="modalTitle">A provider completes your order.</h2><p>Kete is your market and portfolio workspace. Investment orders, investor checks, funding, custody and execution take place in your selected licensed provider account.</p><div class="investor-data-notice"><span class="notice-pip"></span><div><strong>Provider order activation</strong><p>MyStocks Africa sandbox access is active. Live trading remains under partner review.</p></div></div><button class="investor-quiet" type="button" data-workspace="close-modal">Close</button></div>`;
    backdrop.hidden = false;
  }
  if (action.dataset.workspace === 'close-modal') document.getElementById('modalBackdrop').hidden = true;
  if (action.dataset.workspace === 'logout') {
    await signOut();
  }
  if (action.dataset.workspace === 'trade-show-all') { model.showAllTrades = !model.showAllTrades; renderPortfolio(); }
  if (action.dataset.workspace === 'trade-delete-cancel') { model.confirmTradeId = null; renderPortfolio(); }
  if (action.dataset.workspace === 'trade-delete-ask') {
    const blocker = deletionBlocker(model.transactions, action.dataset.id);
    if (blocker) toast(blocker); else { model.confirmTradeId = action.dataset.id; renderPortfolio(); }
  }
  if (action.dataset.workspace === 'trade-delete-confirm') {
    const id = action.dataset.id;
    const blocker = deletionBlocker(model.transactions, id);
    if (blocker) { model.confirmTradeId = null; renderPortfolio(); toast(blocker); return; }
    action.disabled = true;
    try {
      const removed = await db(`portfolio_transactions?id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(model.user.id)}&select=id`, { method: 'DELETE', prefer: 'return=representation' });
      if (!Array.isArray(removed) || removed.length !== 1) throw new Error('This trade record could not be deleted. Refresh the page and try again.');
      model.transactions = model.transactions.filter(trade => trade.id !== id);
      model.confirmTradeId = null;
      renderPortfolio();
      toast('Trade record deleted. Your broker account is not affected.');
    } catch (error) { action.disabled = false; toast(error.message); }
  }
  if (action.dataset.workspace === 'unwatch') { try { await db(`watchlist_items?user_id=eq.${encodeURIComponent(model.user.id)}&instrument_id=eq.${encodeURIComponent(action.dataset.id)}`, { method: 'DELETE' }); model.watchlist.delete(action.dataset.id); renderPortfolio(); } catch (error) { toast(error.message); } }
}

document.addEventListener('click', handleClick, true);
document.addEventListener('submit', async event => {
  if (event.target.id === 'confirmationRequestForm') {
    event.preventDefault();
    const form = event.target;
    const submit = form.querySelector('button[type="submit"]');
    if (submit.disabled) return;
    const message = host.querySelector('[data-confirmation-status]');
    submit.disabled = true;
    message.textContent = 'Requesting a new link…';
    message.hidden = false;
    try {
      const email = String(new FormData(form).get('email')).trim();
      await authRequest(`resend?redirect_to=${encodeURIComponent(location.origin)}`, { type: 'signup', email });
      message.textContent = 'If this address has a registration awaiting confirmation, you’ll receive a new link.';
    } catch (error) {
      message.textContent = accountErrorMessage(error);
    } finally { submit.disabled = false; }
    return;
  }
  if (event.target.id === 'recoveryRequestForm') {
    event.preventDefault();
    const email = new FormData(event.target).get('email');
    try {
      const response = await fetch(`${supabaseUrl}/auth/v1/recover?redirect_to=${encodeURIComponent(location.origin)}`, { method: 'POST', headers: { apikey: supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.msg || 'We could not send a reset link.'); }
      host.innerHTML = accountScreen('If an account uses that address, a secure password reset link is on its way.');
    } catch (error) { host.innerHTML = accountScreen(error.message); }
  }
  if (event.target.id === 'passwordUpdateForm') {
    event.preventDefault();
    try {
      const active = await refreshSession();
      if (!active?.access_token) throw new Error('Open the password reset link from your email again.');
      const response = await fetch(`${supabaseUrl}/auth/v1/user`, { method: 'PUT', headers: { apikey: supabaseKey, Authorization: `Bearer ${active.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: new FormData(event.target).get('password') }) });
      if (!response.ok) throw new Error('We could not update your password. Request a fresh reset link and try again.');
      await recordSecurityEvent('password_changed');
      await fetch(`${supabaseUrl}/auth/v1/logout`, { method: 'POST', headers: { apikey: supabaseKey, Authorization: `Bearer ${active.access_token}` } });
      localStorage.removeItem(sessionKey); history.replaceState(null, '', location.pathname); await show('account'); toast('Your password has been updated. Sign in with your new password.');
    } catch (error) { host.innerHTML = accountScreen(error.message); }
  }
  if (event.target.id === 'investorAuthForm') {
    event.preventDefault();
    const form = event.target;
    if (form.getAttribute('aria-busy') === 'true') return;
    const submits = form.querySelectorAll('button[type="submit"]');
    submits.forEach(button => { button.disabled = true; });
    const usePasskey = event.submitter?.value === 'passkey' && form.elements.mode.value === 'signin';
    form.setAttribute('aria-busy', 'true');
    const tabs = form.parentElement.querySelectorAll('[data-auth-mode]');
    tabs.forEach(tab => { tab.disabled = true; });
    try {
      if (form.elements.mode.value === 'signup') await signUp(form);
      else if (usePasskey) await signInWithPasskey(form);
      else await signIn(form);
    } catch (error) {
      if (form.isConnected) {
        if (error.code === 'email_not_confirmed') {
          showEmailConfirmation(form.elements.email.value, 'Confirm your email before signing in.');
          return;
        }
        const message = form.parentElement.querySelector('.investor-message') || document.createElement('div');
        message.className = 'investor-message';
        message.setAttribute('role', 'alert');
        message.textContent = usePasskey
          ? 'Passkey sign-in couldn’t be completed. Try again or sign in with your password.'
          : accountErrorMessage(error);
        if (!message.isConnected) form.before(message);
      }
    } finally {
      submits.forEach(button => { button.disabled = false; });
      form.removeAttribute('aria-busy');
      tabs.forEach(tab => { tab.disabled = false; });
    }
  }
  if (event.target.id === 'tradeRecordForm') {
    event.preventDefault();
    const button = event.target.querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    try { await saveTrade(event.target); }
    catch (error) { toast(error.message); }
    finally { button.disabled = false; }
  }
}, true);
function setAuthMode(mode) {
  const form = document.getElementById('investorAuthForm');
  if (!form) return;
  document.querySelectorAll('[data-auth-mode]').forEach(item => {
    const selected = item.dataset.authMode === mode;
    item.classList.toggle('active', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  form.elements.mode.value = mode;
  form.elements.password.minLength = mode === 'signup' ? 8 : 0;
  form.elements.password.autocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  form.querySelector('.investor-name-field').hidden = mode !== 'signup';
  form.querySelector('[data-workspace="recover"]').hidden = mode === 'signup';
  form.querySelector('[data-workspace="confirmation"]').hidden = mode === 'signup';
  const passkeyButton = form.querySelector('button[value="passkey"]');
  if (passkeyButton) passkeyButton.hidden = mode === 'signup';
  form.querySelector('button[type="submit"]').innerHTML = mode === 'signup' ? 'Create Kete account <span>↗</span>' : 'Sign in securely <span>↗</span>';
}
// Health-check link: open the model plan for the investor's band and currency.
document.addEventListener('click', event => {
  const link = event.target.closest('[data-plan-open]');
  if (!link) return;
  const form = host?.querySelector('.model-plan-form');
  if (!form) return;
  if ([...form.elements.plan.options].some(option => option.value === link.dataset.planOpen)) form.elements.plan.value = link.dataset.planOpen;
  if ([...form.elements.currency.options].some(option => option.value === link.dataset.planCurrency)) form.elements.currency.value = link.dataset.planCurrency;
  form.dispatchEvent(new Event('change', { bubbles: true }));
  form.closest('.model-plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  form.elements.plan.focus({ preventScroll: true });
});
document.addEventListener('click', event => {
  const tab = event.target.closest('[data-auth-mode]');
  if (!tab) return;
  setAuthMode(tab.dataset.authMode);
  history.replaceState(null, '', '#' + tab.dataset.authMode);
}, true);
document.addEventListener('input', event => {
  if (event.target.id !== 'marketSearch') return;
  model.marketQuery = event.target.value.trim();
  clearTimeout(model.searchTimer);
  model.searchTimer = setTimeout(() => loadMarket(), 350);
});

if (supabaseUrl && supabaseKey && host) {
  trackEdits(host);
  window.addEventListener('storage', event => {
    if (event.key !== sessionKey || !isAdmin || session()?.user?.id === model.user?.id) return;
    clearPrivateMarket();
    if (['overview', 'explore', 'compare', 'portfolio', 'providers', 'research', 'stock-chart', 'us-filings', 'checklist', 'operations'].includes(model.view)) {
      host.replaceChildren();
      show(model.view);
    }
  });
  window.setInterval(async () => {
    if (model.view !== 'portfolio' || !model.user || document.visibilityState !== 'visible') return;
    await loadPortfolioQuotes();
    if (model.view === 'portfolio') renderPortfolio();
  }, 5 * 60 * 1000);
  document.querySelector('[data-view="overview"]')?.setAttribute('aria-label', 'Investment dashboard');
  const recoveryHash = new URLSearchParams(location.hash.slice(1));
  const signupCallback = readSignupCallback(location.hash);
  const deviceCallback = readDeviceCallback(location.hash);
  if (deviceCallback) {
    finishDeviceVerification(deviceCallback);
  } else if (recoveryHash.get('type') === 'recovery' && recoveryHash.get('access_token')) {
    const recovered = { access_token: recoveryHash.get('access_token'), refresh_token: recoveryHash.get('refresh_token'), expires_in: Number(recoveryHash.get('expires_in') || 3600), expires_at: Number(recoveryHash.get('expires_at') || Math.floor(Date.now() / 1000) + 3600) };
    localStorage.setItem(sessionKey, JSON.stringify(recovered)); showPasswordUpdate();
  } else if (signupCallback?.status === 'check') {
    finishSignupConfirmation(signupCallback.token);
  } else if (signupCallback?.status === 'invalid') {
    showEmailConfirmation('', 'This confirmation link has expired or has already been used. Request a new link below.');
  } else if (recoveryHash.has('error')) {
    show('account', 'signin', 'This email link is no longer valid. You can request another confirmation or password reset link.');
  } else if (location.hash === '#confirm-email') {
    showEmailConfirmation();
  } else if (location.hash === '#signup' || location.hash === '#signin') {
    show('account', location.hash.slice(1));
  } else {
    const [hashView, query] = location.hash.slice(1).split('?');
    // Paystack returns to /?return=plus&reference=… after checkout; the Practice page confirms the payment.
    const initial = new URLSearchParams(location.search).get('return') === 'plus' ? 'practice' : hashView;
    if (['research', 'stock-chart'].includes(initial)) selectedCompany = companyResearchSymbol(new URLSearchParams(query).get('symbol'));
    show(['overview', 'explore', 'compare', 'portfolio', 'invest', 'broker', 'practice', 'verify', 'security', 'watchlist', 'alerts', 'plan', 'learn', 'providers', 'research', 'stock-chart', 'us-filings', 'operations', 'checklist', 'exchange-rates', 'help'].includes(initial) ? initial : 'overview');
  }
}

watchPasswordFields();
