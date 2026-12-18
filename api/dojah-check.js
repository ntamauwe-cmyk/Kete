// TEMPORARY diagnostic: reports which DOJAH_* env vars are present/valid on the running build.
// Booleans and lengths only — never the values. Disabled on production. Remove after debugging.
import { dojahEnvironment } from './_dojah.js';

export default function handler(req, res, env = process.env) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (env.VERCEL_ENV === 'production') { res.status(404).end(JSON.stringify({ error: 'not found' })); return; }

  const v = { appId: env.DOJAH_APP_ID ?? '', secret: env.DOJAH_SECRET_KEY ?? '', publicKey: env.DOJAH_PUBLIC_KEY ?? '', widgetId: env.DOJAH_WIDGET_ID ?? '' };
  const present = { appId: v.appId.length > 0, secret: v.secret.length > 0, publicKey: v.publicKey.length > 0, widgetId: v.widgetId.length > 0 };
  const valid = {
    appId: /^[A-Za-z0-9]{8,64}$/.test(v.appId),
    secret: v.secret.length >= 16,
    publicKey: /^[\w-]{8,100}$/.test(v.publicKey),
    widgetId: /^[A-Za-z0-9]{8,64}$/.test(v.widgetId)
  };
  const length = { appId: v.appId.length, secret: v.secret.length, publicKey: v.publicKey.length, widgetId: v.widgetId.length };
  const { mode, reason = null } = dojahEnvironment(env);
  res.status(200).end(JSON.stringify({
    mode, reason, vercelEnv: env.VERCEL_ENV ?? null, branch: env.VERCEL_GIT_COMMIT_REF ?? null,
    present, valid, length
  }));
}
