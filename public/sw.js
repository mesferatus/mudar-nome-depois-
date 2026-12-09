// Kairotec · service worker
// - Na instalação baixa TODOS os arquivos do app (precache.json) → abre e funciona 100% sem internet
// - Com rede, busca sempre a versão mais nova, então o app se atualiza sozinho
const C = 'kairotec-v3'
const SCOPE = self.registration.scope
self.addEventListener('install', e => {
  self.skipWaiting()
  e.waitUntil(caches.open(C).then(async c => {
    await c.addAll([SCOPE, SCOPE + 'logo.svg', SCOPE + 'manifest.webmanifest']).catch(() => {})
    try {
      const { files } = await (await fetch(SCOPE + 'precache.json', { cache: 'no-store' })).json()
      // aos poucos, para não travar a rede; um arquivo que falhe não impede o resto
      for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(f => c.add(SCOPE + f).catch(() => {})))
    } catch { /* sem lista: continua com cache sob demanda */ }
  }))
})
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return
  const url = new URL(e.request.url)
  // arquivos com hash no nome nunca mudam: cache primeiro (rápido e offline)
  if (/\/assets\/.+-[\w-]{8,}\.\w+$/.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(C).then(c => c.put(e.request, copy)); return res })))
    return
  }
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r })
    .catch(() => caches.match(e.request).then(r => r || caches.match(SCOPE))))
})
// botões de ação nas notificações (Concluir / Adiar 1h)
self.addEventListener('notificationclick', e => {
  e.notification.close()
  const data = e.notification.data || {}
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const msg = { type: 'kairotec:notif', action: e.action || 'abrir', data }
    if (cs[0]) { cs[0].postMessage(msg); return cs[0].focus() }
    return self.clients.openWindow(SCOPE + '#notif=' + encodeURIComponent(JSON.stringify(msg)))
  }))
})
