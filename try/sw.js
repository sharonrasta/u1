// A page may share memory between threads, which the slicer needs, only when it arrives with these three headers. GitHub Pages
// cannot send them, so they are added here, on the phone. Nothing is stored.
const HEADERS = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};
/** This folder. The app lives beside it, at the same address. */
const HERE = self.registration.scope;
/** What the slicer may do: run, and read the files of this folder. It makes small pieces of code while it runs, so it needs that word. */
const SLICER = `default-src 'none'; script-src ${HERE} 'unsafe-eval'; worker-src ${HERE}; connect-src ${HERE}`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && e.request.url.startsWith(HERE)) e.respondWith(withHeaders(e.request));
});

async function withHeaders(request) {
  // Always the newest version: this page changes from one trial to the next.
  const res = await fetch(request, { cache: 'no-cache' });
  if (!res.body) return res;
  const headers = new Headers(res.headers);
  for (const [name, value] of Object.entries(HEADERS)) headers.set(name, value);
  if (new URL(request.url).pathname.endsWith('/slicer/worker.js')) headers.set('Content-Security-Policy', SLICER);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}
