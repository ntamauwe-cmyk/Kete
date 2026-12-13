// Marks the page as running inside the installed Kete app (Android app or home-screen install),
// so app-only styles apply. The Android app opens /?source=app.
export function detectAppMode(win = window) {
  const params = new URLSearchParams(win.location.search);
  let app = params.get('source') === 'app';
  try {
    if (app) win.sessionStorage.setItem('kete-app', '1');
    else app = win.sessionStorage.getItem('kete-app') === '1';
  } catch { /* storage blocked: rely on the URL and display mode */ }
  if (!app && win.matchMedia) app = win.matchMedia('(display-mode: standalone)').matches;
  win.document.documentElement.classList.toggle('is-app', app);
  return app;
}

// Offline screen: register the small service worker (it caches only the offline page).
export function registerOfflineScreen(win = window) {
  if (!('serviceWorker' in win.navigator) || win.location.protocol !== 'https:') return;
  win.addEventListener('load', () => { win.navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
