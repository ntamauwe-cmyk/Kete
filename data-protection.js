// Shared rules for what may reach a browser. Used by the test suite and the post-build bundle check.
// Server-only credentials live in Vercel environment variables and are read only by api/ routes.
export const serverOnlyEnv = [
  'ALPACA_PAPER_KEY_ID', 'ALPACA_PAPER_SECRET_KEY', 'ALPACA_PAPER_OWNER_USER_ID',
  'MYSTOCKS_SANDBOX_API_KEY', 'SEC_EDGAR_USER_AGENT', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY'
];

// Credential shapes that must never appear in shipped files. The Supabase publishable key is public by design.
export const secretPatterns = [
  ['MyStocks secret key', /\bsk_(?:sandbox|live|test)_[A-Za-z0-9]{8,}/],
  ['Supabase secret key', /\bsb_secret_[A-Za-z0-9_-]{8,}/],
  ['Supabase service-role JWT', /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]*cm9sZSI6InNlcnZpY2Vfcm9sZS[A-Za-z0-9_-]*/],
  ['Alpaca key ID', /\b(?:PK|AK)[A-Z0-9]{18}\b/],
  ['private key block', /-----BEGIN [A-Z ]*PRIVATE KEY-----/]
];

export function findExposures(text) {
  const found = serverOnlyEnv.filter(name => text.includes(name)).map(name => `server variable ${name}`);
  for (const [label, pattern] of secretPatterns) if (pattern.test(text)) found.push(label);
  return found;
}

// Plain-HTTP URLs, except XML namespace identifiers (names, not connections) and loopback defaults inside
// libraries (for example auth-js falls back to http://localhost:9999 when no project URL is given); loopback
// traffic never leaves the device and the Content-Security-Policy blocks it in any case.
export function insecureUrls(text) {
  return [...text.matchAll(/http:\/\/[^\s'"`)<>]+/g)].map(m => m[0])
    .filter(url => !/^http:\/\/(?:www\.w3\.org\/|localhost(?:[:/]|$)|127\.0\.0\.1(?:[:/]|$)|\[::1\])/.test(url));
}
