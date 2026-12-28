// A page may share memory between threads, which a slicer needs, only when it arrives with these three headers. GitHub Pages
// cannot send them, so they are added here, on the phone. Nothing is stored.
const HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(withHeaders(e.request));
});

async function withHeaders(request) {
  // Always the newest version: this page changes from one trial to the next.
  const res = await fetch(request, { cache: 'no-cache' });
  if (!res.body) return res;
  const headers = new Headers(res.headers);
  for (const [name, value] of Object.entries(HEADERS)) headers.set(name, value);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
