// Dojah identity checks (EasyOnboard: BVN/NIN government data, selfie liveness, AML screening).
// The widget's success callback only means the flow finished, so Kete's server fetches the result from Dojah
// and passes VERIFIED to MyStocks only when every required check passed. Nothing else is sent to MyStocks.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RequestError } from './mystocks-sandbox.js';

const roots = { sandbox: 'https://sandbox.dojah.io', live: 'https://api.dojah.io' };
const referenceLife = 24 * 3600 * 1000;

export function dojahEnvironment(env = process.env) {
  const settings = {
    appId: env.DOJAH_APP_ID ?? '', secret: env.DOJAH_SECRET_KEY ?? '', publicKey: env.DOJAH_PUBLIC_KEY ?? '', widgetId: env.DOJAH_WIDGET_ID ?? ''
  };
  const complete = /^[A-Za-z0-9]{8,64}$/.test(settings.appId) && settings.secret.length >= 16 &&
    /^[\w-]{8,100}$/.test(settings.publicKey) && /^[A-Za-z0-9]{8,64}$/.test(settings.widgetId);
  if (!complete) return { mode: 'off', reason: 'Dojah keys are not configured.' };
  if (env.VERCEL_ENV === 'production') {
    if (env.DOJAH_LIVE_ENABLED !== 'true') return { mode: 'off', reason: 'Dojah live checks have not been switched on.' };
    return { mode: 'live', root: roots.live, ...settings };
  }
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'kete-brand-assets') return { mode: 'sandbox', root: roots.sandbox, ...settings };
  return { mode: 'off', reason: 'Dojah is not configured for this environment.' };
}

// A reference ties one check to one investor without storing anything: kete<issued>x<signature over user and time>.
export function issueReference(userId, secret, now = Date.now()) {
  const issued = now.toString(36);
  return 'kete' + issued + 'x' + createHmac('sha256', secret).update(userId + ':' + issued).digest('hex').slice(0, 32);
}

export function referenceBelongs(reference, userId, secret, now = Date.now()) {
  const match = /^kete([a-z0-9]{6,12})x([a-f0-9]{32})$/.exec(reference ?? '');
  if (!match) return false;
  const issued = Number.parseInt(match[1], 36);
  if (!(issued <= now + 60000 && now - issued <= referenceLife)) return false;
  const expected = createHmac('sha256', secret).update(userId + ':' + match[1]).digest('hex').slice(0, 32);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(match[2]));
}

// Dojah's hosted page opens in its own tab, so no outside script runs inside Kete (which keeps the sign-in session).
// No personal details go in the address; the investor enters them on Dojah's page.
export function hostedLink(dojah, reference) {
  const url = new URL('https://identity.dojah.io');
  url.searchParams.set('widget_id', dojah.widgetId);
  url.searchParams.set('reference_id', reference);
  url.searchParams.set('metadata[kete_reference]', reference);
  return url.href;
}

export async function readVerification(dojah, reference, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(dojah.root + '/api/v1/kyc/verification?reference_id=' + encodeURIComponent(reference), {
      headers: { AppId: dojah.appId, Authorization: dojah.secret, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(10000)
    });
  } catch { throw new RequestError(502, 'Dojah did not respond. Try again shortly.'); }
  if (response.status === 404) return null;
  if (!response.ok) throw new RequestError(502, 'Dojah could not return the identity check right now.');
  const body = await response.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new RequestError(502, 'Dojah returned an unreadable identity check.');
  return body.entity && typeof body.entity === 'object' ? body.entity : body;
}

const passed = check => check?.status === true;

// Decides what one Dojah record means for Kete. Only 'verified' is sent to MyStocks.
export function identityDecision(record, reference) {
  if (!record) return { state: 'not-found', message: 'Dojah has no result for this check yet. If you just finished, try again in a minute.' };
  const echoed = record.metadata && typeof record.metadata === 'object' ? record.metadata.kete_reference : undefined;
  if (record.reference_id !== reference && echoed !== reference) return { state: 'review', message: 'This check could not be matched to your account. Kete support will review it.' };
  const status = String(record.verification_status ?? '').toLowerCase();
  if (status === 'ongoing' || status === 'pending') return { state: 'pending', message: 'Dojah is still checking your details. Try again in a few minutes.' };
  if (status === 'abandoned') return { state: 'incomplete', message: 'The identity check was not finished. Start it again when you are ready.' };
  if (status === 'failed') return { state: 'failed', message: 'Dojah could not verify your identity. Check that your BVN or NIN details match your bank records and try again.' };
  if (status !== 'completed' || record.status !== true) return { state: 'review', message: 'Your identity check needs a manual review. Kete support will contact you.' };
  const data = record.data ?? {};
  if (!passed(data.government_data) || !passed(data.selfie)) {
    return { state: 'failed', message: 'Your ID details or selfie could not be confirmed. Try again in good light, with details that match your bank records.' };
  }
  // AML: no screening result, or any match, goes to a person; it is never passed or failed automatically.
  if (!record.aml || typeof record.aml !== 'object' || record.aml.status !== false) {
    return { state: 'review', message: 'Your identity check needs a manual review. Kete support will contact you.' };
  }
  const idType = String(record.id_type ?? '').toUpperCase();
  return {
    state: 'verified', message: 'Identity verified.',
    kyc: { status: 'VERIFIED', level: 'FULL', provider: 'dojah', reference, ...(idType === 'NIN' ? { idDocumentType: 'NATIONAL_ID' } : {}) }
  };
}
