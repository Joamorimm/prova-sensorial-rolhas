// Service worker simples: guarda o "casco" da app em cache para abrir mais rápido
// e funcionar minimamente offline. Nunca cacheia a API nem o Socket.IO — esses
// têm de ir sempre à rede, para os dados nunca ficarem desatualizados.
// 16/12/2026: a página (index.html) passa a ir primeiro à rede e só usa a cache se não houver
// rede — antes era o contrário, e quem abria a app via a versão antiga até à visita seguinte.
// Os restantes ficheiros (ícones, manifest) continuam a abrir da cache e a atualizar por trás.
const CACHE = 'prova-sensorial-v2';
const ASSETS = ['/', '/index.html', '/manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

function guardarNaCache(req, resp) {
  if (resp && resp.ok) {
    const copy = resp.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return resp;
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return; // sempre à rede
  if (e.request.method !== 'GET') return;

  const ePagina = e.request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html';
  if (ePagina) {
    // rede primeiro (versão mais recente), cache só como plano B sem rede
    e.respondWith(
      fetch(e.request)
        // guarda sem o "?v=..." da verificação de versão nova, para não acumular uma cópia por pedido
        .then((resp) => guardarNaCache(url.search ? url.pathname : e.request, resp))
        .catch(() => caches.match(e.request, { ignoreSearch: true }).then((c) => c || caches.match('/index.html')))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then((cached) => {
      const fetchPromise = fetch(e.request)
        .then((resp) => guardarNaCache(e.request, resp))
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
