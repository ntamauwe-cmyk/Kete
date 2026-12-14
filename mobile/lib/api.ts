import * as SecureStore from 'expo-secure-store';

// Public values: the same publishable key the website ships in its HTML.
export const supabaseUrl = 'https://hfopxognxnydxkbhiiuz.supabase.co';
const supabaseKey = 'sb_publishable_b5pomcdm-Jl8CtQUQDWPww_cd2wKfDq';

// Kete's own API. Test builds can point at the Preview with EXPO_PUBLIC_KETE_API.
export const apiBase = process.env.EXPO_PUBLIC_KETE_API || 'https://www.ketecapital.com';
export const siteBase = 'https://www.ketecapital.com';

const sessionKey = 'kete-session';

export type Session = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: { id: string; email?: string; user_metadata?: { display_name?: string } };
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function withExpiry(payload: any): Session {
  return { ...payload, expires_at: payload.expires_at || Math.floor(Date.now() / 1000) + (payload.expires_in || 3600) };
}

async function authRequest(path: string, body: unknown) {
  const response = await fetch(`${supabaseUrl}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: supabaseKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(payload.msg || payload.message || payload.error_description || 'That did not work. Try again.', response.status);
  }
  return payload;
}

export async function loadSession(): Promise<Session | null> {
  const raw = await SecureStore.getItemAsync(sessionKey);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function saveSession(session: Session | null) {
  if (session) await SecureStore.setItemAsync(sessionKey, JSON.stringify(session));
  else await SecureStore.deleteItemAsync(sessionKey);
}

export async function signIn(email: string, password: string) {
  const session = withExpiry(await authRequest('token?grant_type=password', { email: email.trim(), password }));
  await saveSession(session);
  return session;
}

export async function signUp(email: string, password: string, displayName: string) {
  const payload = await authRequest(`signup?redirect_to=${encodeURIComponent(siteBase)}`, {
    email: email.trim(), password, data: { display_name: displayName.trim() }
  });
  if (!payload.access_token) return null; // Email confirmation needed first.
  const session = withExpiry(payload);
  await saveSession(session);
  await fetch(`${supabaseUrl}/rest/v1/profiles`, {
    method: 'POST',
    headers: { apikey: supabaseKey, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ user_id: session.user.id, display_name: displayName.trim() || null })
  }).catch(() => undefined);
  return session;
}

export async function resetPassword(email: string) {
  await authRequest(`recover?redirect_to=${encodeURIComponent(siteBase)}`, { email: email.trim() });
}

export async function signOut() {
  const current = await loadSession();
  await saveSession(null);
  if (current) {
    fetch(`${supabaseUrl}/auth/v1/logout`, { method: 'POST', headers: { apikey: supabaseKey, Authorization: `Bearer ${current.access_token}` } }).catch(() => undefined);
  }
}

let refreshing: Promise<Session | null> | null = null;

export async function freshSession(): Promise<Session | null> {
  const current = await loadSession();
  if (!current?.refresh_token) return null;
  if (current.expires_at > Math.floor(Date.now() / 1000) + 60) return current;
  if (!refreshing) {
    refreshing = authRequest('token?grant_type=refresh_token', { refresh_token: current.refresh_token })
      .then(async payload => { const next = withExpiry(payload); await saveSession(next); return next; })
      .catch(async error => {
        if (error instanceof ApiError && [400, 401, 403].includes(error.status)) { await saveSession(null); return null; }
        throw error;
      })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function db<T = any>(path: string): Promise<T> {
  const session = await freshSession();
  if (!session) throw new ApiError('Sign in to continue.', 401);
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: { apikey: supabaseKey, Authorization: `Bearer ${session.access_token}` }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload.message || 'Your account could not load.', response.status);
  return payload as T;
}

export async function isAdmin(): Promise<boolean> {
  try {
    const rows = await db<unknown[]>('kete_admins?select=user_id&limit=1');
    return Array.isArray(rows) && rows.length > 0;
  } catch { return false; }
}

// Market data from MyStocks Africa through Kete's API. Shown only where the API allows it.
async function kete(path: string, params: Record<string, string>, admin: boolean) {
  const query = new URLSearchParams(params);
  const headers: Record<string, string> = {};
  if (admin) {
    const session = await freshSession();
    if (session) { headers.Authorization = `Bearer ${session.access_token}`; query.set('scope', 'admin-preview'); }
  }
  const response = await fetch(`${apiBase}/api/${path}?${query}`, { headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload.error || 'Not available right now.', response.status);
  return payload;
}

export type Asset = {
  symbol: string; name?: string; exchange?: string; exchangeMic?: string; currency?: string;
  assetClass?: string; logoUrl?: string | null;
};
export type Quote = { symbol: string; currency?: string; exchange?: string; exchangeMic?: string; price?: number; lastPrice?: number; close?: number; previousClose?: number; changePct?: number; asOf?: string; bid?: number | null; ask?: number | null };

export async function marketAssets(admin: boolean, exchange?: string): Promise<{ assets: Asset[]; quotes: Quote[] }> {
  const params: Record<string, string> = { mode: 'assets', limit: '50', assetClass: 'STOCK' };
  if (exchange) params.exchange = exchange;
  const payload = await kete('mystocks-market', params, admin);
  const assets: Asset[] = Array.isArray(payload.data) ? payload.data : [];
  const symbols = [...new Set(assets.map(a => a.symbol).filter(s => /^[A-Z0-9._:-]{1,32}$/i.test(s)))].slice(0, 50);
  let quotes: Quote[] = [];
  if (symbols.length) {
    try {
      const quotePayload = await kete('mystocks-market', { mode: 'quotes', symbols: symbols.join(',') }, admin);
      quotes = Array.isArray(quotePayload.data) ? quotePayload.data : [];
    } catch { quotes = []; }
  }
  return { assets, quotes };
}

export type Bar = { time: string; open?: number; high?: number; low?: number; close: number };

export async function priceHistory(symbol: string, period: string, admin: boolean): Promise<Bar[]> {
  const session = await freshSession();
  const headers: Record<string, string> = session ? { Authorization: `Bearer ${session.access_token}` } : {};
  const response = await fetch(`${apiBase}/api/chart-history?${new URLSearchParams({ symbol, period, source: 'mystocks' })}`, { headers });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.symbol !== symbol || !Array.isArray(payload.bars)) {
    throw new ApiError(payload?.error || 'The chart could not load.', response.status);
  }
  const start = Number.isInteger(payload.visibleIndex) ? payload.visibleIndex : 0;
  return payload.bars.slice(start).filter((bar: Bar) => Number.isFinite(bar?.close) && !Number.isNaN(Date.parse(bar.time)));
}

export async function companyProfile(symbol: string): Promise<{ name?: string; description?: string; logoUrl?: string | null }> {
  const session = await freshSession();
  const headers: Record<string, string> = session ? { Authorization: `Bearer ${session.access_token}` } : {};
  const response = await fetch(`${apiBase}/api/mystocks-research?${new URLSearchParams({ symbol })}`, { headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(payload.error || 'No company profile yet.', response.status);
  return payload.company || {};
}

// Only MyStocks's own hosted SVG logos are shown.
export function safeLogo(url?: string | null) {
  return typeof url === 'string' && /^https:\/\/mystocks\.africa\/logos\/[A-Za-z0-9._-]+\.svg$/.test(url) ? url : null;
}

export function quoteFor(quotes: Quote[], asset: Asset) {
  return quotes.find(q => q.symbol === asset.symbol && (!asset.currency || q.currency === asset.currency)) || null;
}

export function quoteValues(quote?: Quote | null) {
  const raw = quote?.price ?? quote?.lastPrice ?? quote?.close;
  const price = typeof raw === 'number' && raw > 0 ? raw : null;
  if (price === null) return { price: null, percent: null };
  const previous = quote?.previousClose;
  const percent = typeof previous === 'number' && previous > 0 ? (price - previous) / previous * 100 : (typeof quote?.changePct === 'number' ? quote.changePct : null);
  return { price, percent };
}

export function money(value: number, currency = 'NGN') {
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: value < 10 ? 2 : 2 }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}
