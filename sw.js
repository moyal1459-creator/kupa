/* Keeps the app on the phone so it opens without internet, and checks the reminders about once a day.
   Raise the number with every change. */
importScripts('core.js');
/* The reading engine is large and does not change, so it stays through updates. A new engine needs a new name here. */
const BIG = 'kupa-read-1', C = 'kupa-v13', F = ['./', 'index.html', 'style.css', 'core.js', 'app.js', 'wood.jpg', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'read/receipt.js', 'read/worker.js', 'fonts/frank.woff', 'fonts/frank-b.woff'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kupa-') && n !== C && n !== BIG).map(n => caches.delete(n)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: u.origin === location.origin }).then(h => h || fetch(e.request).then(r => {
    if (r.ok && /\/read\//.test(u.pathname)) { const k = r.clone(); e.waitUntil(caches.open(BIG).then(c => c.put(e.request, k))); }
    else if (r.ok && u.origin !== location.origin) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); }
    return r;
  })));
});
self.addEventListener('periodicsync', e => { if (e.tag === 'remind') e.waitUntil(remind()); });
async function remind() {
  const S = await DB.get('kv', 'db'); if (!S) return;
  const sent = await DB.get('kv', 'sent') || {};
  for (const r of reminders(S, new Date())) if (!sent[r.key]) { await registration.showNotification('My Bank', { body: r.text, tag: r.key, icon: 'icon-192.png', dir: 'rtl', lang: 'he' }); sent[r.key] = Date.now(); }
  for (const k in sent) if (Date.now() - sent[k] > 9e9) delete sent[k];
  await DB.put('kv', 'sent', sent);
}
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.matchAll({ type: 'window' }).then(w => w[0] ? w[0].focus() : clients.openWindow('./'))); });
