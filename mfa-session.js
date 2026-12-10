export function hasSecondFactorAssurance(token) {
  try {
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return claims.aal === 'aal2';
  } catch {
    return false;
  }
}

export function requiresSecondFactor(user, token) {
  const enrolled = user?.factors?.some(factor => factor.status === 'verified' && factor.factor_type === 'totp');
  return Boolean(enrolled && !hasSecondFactorAssurance(token));
}
