// Three jobs. It keeps the app itself on the phone, so that it opens at once and can explain what is wrong when nothing
// else works. It lets the app show the printer's own pages in a frame: whatever such a page asks for is handed to the app,
// because only the app has a connection to the printer. Nothing from the printer is ever stored here. And it closes the app
// off from all other pages when a model is to be sliced, because only then may the slicer's threads share their memory.
const STORE = 'u1-app-2';
const scope = new URL(self.registration.scope).pathname;
/** Where the printer's pages seem to be. The rest of this web address belongs to others, so they live below the app. */
const root = `${scope}printer`;

self.addEventListener('install', () => self.skipWaiting());
// Other apps can live at this web address, and the app itself keeps a model of its own (`src/slicer/kept.ts`). Only what is left of older versions goes.
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => /^u1-app-/.test(k) && k !== STORE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return;
  if (request.destination === 'iframe') return e.respondWith(printerPage(e, url));
  if (SLICER.test(url.pathname)) return e.respondWith(slicer(request));
  e.respondWith(inFrame(e.clientId).then((yes) => (!yes ? own(request, url) : request.destination === 'worker' ? printer(request, url).then(strictly) : printer(request, url))));
});

// --- The app itself ---

function own(request, url) {
  if (request.method !== 'GET' || !url.pathname.startsWith(scope)) return fetch(request);
  return url.pathname.startsWith(`${scope}assets/`) ? stored(request) : request.mode === 'navigate' && isAlone(url) ? newest(request).then((res) => withHeaders(res, ALONE)) : newest(request);
}

/** Files whose name changes with every version: once stored they are always right. */
async function stored(request) {
  const store = await caches.open(STORE);
  const hit = await store.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await store.put(request, res.clone());
  return res;
}

/** The page itself: the newest version when it comes quickly, otherwise the stored one. */
async function newest(request) {
  const store = await caches.open(STORE);
  const name = request.url.split('?')[0];
  const old = await store.match(name);
  try {
    const res = await fetch(request, old ? { signal: AbortSignal.timeout(3000) } : {});
    if (res.ok && request.mode === 'navigate' && old && (await old.clone().text()) !== (await res.clone().text())) await dropFiles(store);
    if (res.ok && !/\.exe$/.test(name)) await store.put(name, res.clone());
    return res;
  } catch (err) {
    if (old) return old;
    throw err;
  }
}

/** A new version arrived: the files of the previous one are of no use any more. Only the slicer itself hardly ever changes, and it is large. */
async function dropFiles(store) {
  for (const r of await store.keys()) if (new URL(r.url).pathname.startsWith(`${scope}assets/`) && !ENGINE.test(r.url)) await store.delete(r);
}

// --- The slicer ---

const SLICER = new RegExp(`^${scope}assets/(slicer|orca-engine)-`);
const ENGINE = /\/orca-engine-[^/]+$/;
/** The app asks for its page like this when a model is to be sliced. See `src/slicer/alone.ts`. */
const isAlone = (url) => url.searchParams.has('model');
/** Threads may share memory only on a page that arrives with these two. Whatever hosts the app need not know about them. */
const STRICT = { 'cross-origin-embedder-policy': 'require-corp' };
const ALONE = { ...STRICT, 'cross-origin-opener-policy': 'same-origin' };
/** What the slicer may do: run, and read its own files, which are public anyway. It makes small pieces of code while it runs, so it needs that word. */
const HERE = `${self.registration.scope}assets/`;
const RIGHTS = { ...STRICT, 'content-security-policy': `default-src 'none'; script-src ${HERE} 'unsafe-eval'; worker-src blob:; connect-src ${HERE}` };

async function slicer(request) {
  const res = await stored(request);
  if (ENGINE.test(request.url)) {
    const store = await caches.open(STORE);
    for (const r of await store.keys()) if (ENGINE.test(r.url) && r.url !== request.url) await store.delete(r);
  }
  return /\/worker\.js$/.test(request.url) ? withHeaders(res, RIGHTS) : res;
}

function withHeaders(res, more) {
  if (!res.body) return res;
  const headers = new Headers(res.headers);
  for (const [name, value] of Object.entries(more)) headers.set(name, value);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// --- The printer's pages ---

/**
 * What such a page may do. All of them bring everything along that they need, so nothing in them has to reach another place.
 * A file with a clever name could still slip a script into one of them, and this keeps it from sending anything away.
 */
const RULES = "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

/** Pages in the frame, and whatever works for them. The app itself has no frames of its own, and of its threads only the slicer asks for anything. */
const frames = new Map();
/** Windows with the app in them. */
const apps = async () => (await self.clients.matchAll({ type: 'window' })).filter((c) => c.frameType !== 'nested');

async function inFrame(id) {
  if (!id) return false;
  if (!frames.has(id)) {
    const client = await self.clients.get(id);
    frames.set(id, !!client && client.frameType !== 'top-level' && client.frameType !== 'auxiliary');
  }
  return frames.get(id);
}

/** Inside a page that is closed off from all others, frames and their workers have to say that they are as strict. */
const strictly = async (res) => ((await apps()).some((c) => isAlone(new URL(c.url))) ? withHeaders(res, STRICT) : res);

async function printerPage(e, url) {
  if (e.resultingClientId) frames.set(e.resultingClientId, true);
  const res = await strictly(await printer(e.request, url));
  if (!/^text\/html/i.test(res.headers.get('content-type') ?? '')) return res;
  const page = await res.text();
  const first = page.match(/<head[^>]*>/i) ?? page.match(/<html[^>]*>/i) ?? page.match(/<!doctype[^>]*>/i);
  const at = first ? first.index + first[0].length : 0;
  const headers = new Headers(res.headers);
  headers.set('content-security-policy', RULES);
  headers.set('referrer-policy', 'no-referrer');
  return new Response(`${page.slice(0, at)}<script>(${beforeThePage})(${JSON.stringify(root)})</script>${page.slice(at)}`, { status: res.status, headers });
}

/** Asks the app to fetch something from the printer. The content is taken from it piece by piece, as it is needed. */
async function printer(request, url) {
  const all = await apps();
  const app = all.find((c) => c.focused) ?? all.find((c) => c.visibilityState === 'visible') ?? all[0];
  if (!app) return new Response('', { status: 503 });
  const body = request.method === 'GET' || request.method === 'HEAD' ? null : await request.arrayBuffer();
  const { port1: port, port2 } = new MessageChannel();
  return new Promise((resolve) => {
    let feed;
    port.onmessage = ({ data: m }) => {
      if (m.status) {
        const headers = new Headers(m.headers);
        for (const h of ['content-length', 'content-encoding', 'content-security-policy', 'x-frame-options']) headers.delete(h);
        if (headers.has('location') && m.status > 300 && m.status < 400) {
          const to = new URL(headers.get('location'), url);
          if (to.origin === url.origin && !to.pathname.startsWith(`${root}/`)) to.pathname = root + to.pathname;
          return resolve(Response.redirect(to, m.status));
        }
        const empty = request.method === 'HEAD' || [204, 205, 304].includes(m.status);
        resolve(new Response(empty ? null : new ReadableStream({ start: (c) => void (feed = c), pull: () => port.postMessage('more'), cancel: () => port.postMessage('stop') }), { status: m.status, headers }));
      } else if (m.piece) feed.enqueue(m.piece);
      else if (m.broken) feed.error(new TypeError('connection lost'));
      else feed.close();
    };
    // Pages write some addresses from where they are, and others from the top of the printer.
    const path = url.pathname.startsWith(`${root}/`) ? url.pathname.slice(root.length) : url.pathname;
    app.postMessage({ u1: 'fetch', method: request.method, path: path + url.search, headers: Object.fromEntries(request.headers), body }, [port2]);
  });
}

/** Runs inside every page of the printer before anything of its own. A socket cannot be handed over like a request, so it opens through the app. */
function beforeThePage(root) {
  const { u1Door: door } = window.parent;
  if (!door) return;
  const Real = window.WebSocket;
  class Socket extends EventTarget {
    constructor(address, protocols) {
      super();
      const url = new URL(address, location.href);
      if (url.host !== location.host) return new Real(address, protocols);
      Object.assign(this, { url: url.href, readyState: 0, protocol: '', extensions: '', binaryType: 'blob', bufferedAmount: 0, onopen: null, onmessage: null, onclose: null, onerror: null });
      this.line = door.socket((url.pathname.startsWith(`${root}/`) ? url.pathname.slice(root.length) : url.pathname) + url.search);
      this.line.onopen = () => this.tell(1, new Event('open'));
      this.line.onmessage = (m) => this.tell(1, new MessageEvent('message', { data: m.data, origin: url.origin }));
      this.line.onclose = () => this.tell(3, new CloseEvent('close', { code: 1006, wasClean: false }));
    }
    tell(state, event) {
      if (this.readyState === 3) return;
      this.readyState = state;
      this.dispatchEvent(event);
      this[`on${event.type}`]?.(event);
    }
    send(text) {
      if (this.readyState === 0) throw new DOMException('still connecting', 'InvalidStateError');
      if (this.readyState === 1) this.line.send(String(text));
    }
    close(code = 1000, reason = '') {
      if (this.readyState > 1) return;
      this.readyState = 2;
      this.line.close();
      setTimeout(() => this.tell(3, new CloseEvent('close', { code, reason, wasClean: true })));
    }
  }
  for (const [i, name] of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].entries()) Socket[name] = Socket.prototype[name] = i;
  window.WebSocket = Socket;
  // The app's own helper stands behind this address too, and must stay the only one.
  if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});

  // Requests are answered wherever they go, but a page or a worker is found only below the app's own address.
  const ours = (to) => /^http/.test(to.protocol) && to.origin === location.origin;
  const inside = (to) => {
    const url = new URL(to, location.href);
    if (ours(url) && !url.pathname.startsWith(`${root}/`)) url.pathname = root + url.pathname;
    return url;
  };
  for (const name of ['Worker', 'SharedWorker']) {
    const Plain = window[name];
    if (Plain) window[name] = class extends Plain { constructor(at, ...rest) { super(inside(at), ...rest); } };
  }
  // Another page of the printer opens in this frame, because nowhere else would it find the printer.
  const linkOf = (e) => (e.button || e.ctrlKey || e.metaKey || e.shiftKey ? null : e.target.closest?.('a[href]'));
  addEventListener('click', (e) => {
    const link = linkOf(e);
    if (!link || !ours(link)) return;
    if (link.hasAttribute('download')) return void (link.href = inside(link.href));
    if (!link.target || link.target === '_self') return;
    e.preventDefault();
    location.assign(inside(link.href));
  }, true);
  addEventListener('click', (e) => {
    const link = linkOf(e);
    if (!link || e.defaultPrevented || link.hasAttribute('download') || !ours(link) || inside(link.href).href === link.href) return;
    e.preventDefault();
    location.assign(inside(link.href));
  });
  addEventListener('submit', (e) => void (ours(new URL(e.target.action)) && (e.target.action = inside(e.target.action))), true);
  window.navigation?.addEventListener('navigate', (e) => {
    const to = new URL(e.destination.url);
    if (e.destination.sameDocument || !e.cancelable || !ours(to) || inside(to).href === to.href) return;
    e.preventDefault();
    location.assign(inside(to));
  });
  const open = window.open;
  window.open = (to, ...rest) => (to && ours(new URL(to, location.href)) ? (location.assign(inside(to)), window) : open.call(window, to, ...rest));
}
