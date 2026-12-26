/* Prima la rete, così gli aggiornamenti arrivano subito; senza rete, l'ultima copia salvata. */
const N = 'tasca-4', F = ['./', 'index.html', 'logica.js', 'manifest.webmanifest', 'icona-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(N).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('tasca-') && x !== N).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !(u.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(u.host))) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(N).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./'))));
});

/* ---------- notifiche ---------- */
const cassetto = f => new Promise((ok, no) => { const a = indexedDB.open('tasca-avvisi', 1); a.onupgradeneeded = () => a.result.createObjectStore('k'); a.onerror = () => no(a.error); a.onsuccess = () => { const t = a.result.transaction('k', 'readwrite'), r = f(t.objectStore('k')); t.oncomplete = () => { a.result.close(); ok(r && r.result); }; t.onerror = () => no(t.error); }; });
const leggi = k => cassetto(s => s.get(k)).catch(() => undefined), scrivi = (k, v) => cassetto(s => { s.put(v, k); }).catch(() => { });
const mostra = (t, body, tag) => self.registration.showNotification(t, { body, tag, icon: 'icona-192.png', badge: 'icona-192.png', lang: 'it' });
async function avvisa() {
  const ora = new Date(), p = n => String(n).padStart(2, '0'), oggi = `${ora.getFullYear()}-${p(ora.getMonth() + 1)}-${p(ora.getDate())}`, min = ora.getHours() * 60 + ora.getMinutes();
  const prova = await leggi('prova');
  if (prova && Date.now() - prova < 3e5) { await scrivi('prova', 0); return mostra('Le notifiche funzionano', 'Da ora ti scrivo io, solo quando serve.', 'prova'); }
  const d = await leggi('dati'), fatti = (await leggi('fatti')) || { v: [], sera: '' }; let n = 0;
  for (const v of d?.voglie || []) if (v.fino <= Date.now() + 6e4 && !fatti.v.includes(v.id)) { await mostra(`${v.n}: ne hai ancora voglia?`, `Sono passate 24 ore${v.c ? `. Costa ${v.c}` : ''}. Apri Tasca e decidi.`, 'v' + v.id); fatti.v.push(v.id); n++; }
  if (d && d.ora != null && min >= d.ora && fatti.sera !== oggi) {
    if (d.d === oggi && d.segnato) await mostra(d.t, d.x, 'sera'); else await mostra('Com\'è andata oggi?', 'Non hai segnato spese. Dimmele a voce in dieci secondi, oppure segna una giornata a zero.', 'sera');
    fatti.sera = oggi; n++;
  }
  fatti.v = fatti.v.slice(-50); await scrivi('fatti', fatti);
  if (!n) return mostra('Tasca', 'Dai un\'occhiata ai tuoi conti di oggi.', 'sera');   // il telefono pretende che ogni avviso si veda
}
self.addEventListener('push', e => e.waitUntil(avvisa()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); if (c) { c.postMessage('oggi'); return c.focus(); } return self.clients.openWindow('./'); })); });
