// PROGYM · service worker (versie c02990f5fb54): bewaart de versleutelde app op het toestel, zodat ze ook zonder verbinding opent.
const CACHE = 'progym-c02990f5fb54';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('progym-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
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
