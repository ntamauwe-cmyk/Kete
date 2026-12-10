export function readSignupCallback(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('type') !== 'signup') return null;
  const token = params.get('access_token');
  if (params.has('error') || !token) return { status: 'invalid' };
  return { status: 'check', token };
}

export async function confirmedSignupEmail(token, getUser) {
  const user = await getUser(token);
  if (typeof user?.email !== 'string' || !user.email || !user.email_confirmed_at) {
    throw new Error('The email confirmation could not be verified.');
  }
  return user.email;
}
