// নেট না থাকলেও পাতা খোলে। দাম বা অর্ডারের তথ্য কখনো জমা রাখে না।
const C = 'kl-17', SHELL = ['/', '/style.css', '/logo.svg', '/app.js', '/common.js', '/logic.js', '/intro.js', '/install.js', '/icon-192.png', '/map.js', '/nav.js', '/home.js', '/places.js', '/scooter.js', '/scene.js', '/fonts/bn.woff2', '/fonts/latin.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const x = r.clone(); caches.open(C).then(c => c.put(u.pathname, x)); } return r; }).catch(() => caches.match(u.pathname)));
});
