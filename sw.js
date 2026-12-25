// PROGYM · service worker (versie b172c811dd9e): bewaart de versleutelde app op het toestel, zodat ze ook zonder verbinding opent.
const CACHE = 'progym-b172c811dd9e', MEDIA = 'progym-media-b83a129111';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './assets/decor/poort-staand.webp', './assets/decor/poort-liggend.webp'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('progym-') && k !== CACHE && k !== 'progym-remind' && k !== MEDIA).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function video(req, cache) {
  const url = req.url.split('?')[0], range = req.headers.get('range');
  let full = await cache.match(url);
  if (!full) { const res = await fetch(url).catch(() => null); if (!res) return new Response('Geen verbinding', { status: 503 }); if (res.status !== 200) return res; await cache.put(url, res.clone()).catch(() => {}); full = res; }
  if (!range) return full;
  const buf = await full.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(range) || [], n = buf.byteLength;
  let from = m[1] ? +m[1] : Math.max(0, n - (+m[2] || 0)), to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (!(from <= to) || from >= n) return new Response(null, { status: 416, headers: { 'content-range': 'bytes */' + n } });
  return new Response(buf.slice(from, to + 1), { status: 206, headers: { 'content-type': 'video/mp4', 'content-length': String(to - from + 1), 'content-range': 'bytes ' + from + '-' + to + '/' + n, 'accept-ranges': 'bytes' } });
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (new URL(req.url).pathname.endsWith('.mp4')) { e.respondWith(caches.open(MEDIA).then((c) => video(req, c))); return; }
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const net = fetch(req, req.mode === 'navigate' ? { cache: 'no-store' } : undefined).then((res) => { if (res && res.ok) cache.put(req.mode === 'navigate' ? './index.html' : req, res.clone()); return res; }).catch(() => null);
    // De app zelf (index.html): eerst het netwerk, zodat je na een update meteen de nieuwste versie ziet. Geen verbinding of trager
    // dan 4 seconden: de bewaarde versie. Al het andere (foto's, modellen): eerst de cache, op de achtergrond vernieuwd.
    const page = new URL(req.url).pathname; if (req.mode === 'navigate' || page.endsWith('/') || page.endsWith('/index.html')) {
      const slow = new Promise((r) => setTimeout(() => r(null), 4000));
      const first = await Promise.race([net, slow]);
      if (first && first.ok) return first;
      const kept = (await cache.match('./index.html')) || (await cache.match(req, { ignoreSearch: true }));
      return kept || (await net) || new Response('Geen verbinding', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    return hit || (await net) || new Response('Geen verbinding', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }));
});
// Herinneringen (zie app/js/core/remind.js): de app legt elke dag alleen de tekst en het uur klaar in de cache. Laat Chrome
// de app af en toe op de achtergrond nakijken (periodieke synchronisatie, alleen geïnstalleerd en waar ondersteund), dan
// toont de service worker de melding als het uur voorbij is. Een tik op de melding opent PROGYM.
self.addEventListener('periodicsync', (e) => {
  if (e.tag !== 'progym-remind') return;
  e.waitUntil((async () => {
    const c = await caches.open('progym-remind'), r = await c.match('./__progym-remind.json');
    if (!r) return;
    const j = await r.json().catch(() => null);
    const d = new Date(), today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (!j || j.date !== today || Date.now() < j.at) return;
    await self.registration.showNotification('PROGYM', { body: j.text, tag: 'progym-training', icon: 'icon-192.png', badge: 'icon-192.png', data: { url: './#home' } });
    await c.delete('./__progym-remind.json');
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of all) { if ('focus' in w) return w.focus(); }
    return self.clients.openWindow((e.notification.data && e.notification.data.url) || './');
  })());
});
