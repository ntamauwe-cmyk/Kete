export function canUsePasskeys(configuredOrigin, { origin, secure, webAuthn }) {
  return Boolean(secure && webAuthn && configuredOrigin?.startsWith('https://') && configuredOrigin === origin);
}

export async function createPasskeyAuth(url, key) {
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, {
    auth: {
      experimental: { passkey: true },
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  }).auth;
}

export async function passkeySignInSession(auth) {
  const { data, error } = await auth.signInWithPasskey();
  if (error) throw error;
  const session = data?.session;
  if (!session?.access_token || !session.refresh_token || !session.user?.id) {
    throw new Error('A verified session was not returned.');
  }
  return session;
}

export async function withPasskeyAccount(auth, session, readSession, operation) {
  if (!session?.access_token || !session.refresh_token || !session.user?.id) {
    throw new Error('Sign in again to manage your passkeys.');
  }
  const { data, error } = await auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token
  });
  if (error) throw error;
  if (data?.user?.id !== session.user.id || !data.user.email_confirmed_at ||
      readSession()?.refresh_token !== session.refresh_token) {
    throw new Error('Sign in again to manage your passkeys.');
  }
  return operation(auth);
}
