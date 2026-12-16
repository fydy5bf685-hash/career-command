// Career Command Center offline support. Caches only the app's own files, never your data.
// Network first (skipping the HTTP cache) so updates show up right away; the saved copy is used only when offline.
// Never answers with nothing: if both the network and the saved copy fail, it shows a small "try again" page.
const CACHE = 'ccc-v20';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './lock-bg.jpg'];
const OFFLINE = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Career HQ</title>' +
  '<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#050505;color:#eee;font:16px -apple-system,system-ui,sans-serif;text-align:center;padding:24px">' +
  '<div><h1 style="font-size:22px">Career HQ couldn’t load</h1><p style="color:#aaa">Check your internet connection, then try again. Your data is safe on this device.</p>' +
  '<button onclick="location.replace(\'./?r=\'+Date.now())" style="font:inherit;font-weight:600;padding:12px 22px;border-radius:999px;border:0;background:#16b386;color:#fff">Try again</button></div></body>';

// Safari won't show a page the helper hands back if it came through a redirect, so rebuild such responses.
async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), {status: res.status, statusText: res.statusText, headers: res.headers});
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f =>
    fetch(f, {cache: 'reload'}).then(clean).then(r => { if (r.ok) return c.put(f, r); }).catch(() => {})
  ))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const nav = e.request.mode === 'navigate';
  e.respondWith((async () => {
    try {
      // Pages are fetched by plain address (not by re-using Safari's navigation request), which iPhone handles reliably.
      const res = await clean(await fetch(nav ? url.href : e.request, {cache: 'no-store'}));
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(nav || url.pathname.endsWith('/') ? './index.html' : url.origin + url.pathname, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(nav ? './index.html' : e.request, {ignoreSearch: true})
        || (nav ? await caches.match('./', {ignoreSearch: true}) : null);
      if (hit) return hit;
      return nav ? new Response(OFFLINE, {headers: {'Content-Type': 'text/html; charset=utf-8'}}) : Response.error();
    }
  })());
});
