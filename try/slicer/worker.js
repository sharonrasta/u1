// The slicer, on a thread of its own: Snapmaker Orca 2.4.3, built for browsers by the project Cloud Slicer (see NOTICE.md).
//
// This page lives at the same address as the app, so what runs here must not reach the app's data, any other site or the
// printer. sw.js gives this thread rules of its own: nothing but the files of this folder. What could keep something or send
// it away is also taken from it here, before any code of the slicer is loaded.

/** The slicer opens its helpers by opening this file again, under this name. */
const helper = self.name === 'em-pthread';
const load = self.fetch.bind(self);
for (const [from, names] of [
  [self, ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'RTCPeerConnection', 'BroadcastChannel', 'indexedDB', 'caches', 'cookieStore', 'Notification']],
  [navigator, ['storage', 'serviceWorker', 'locks', 'usb', 'serial', 'hid', 'sendBeacon']],
]) {
  for (const name of names) for (let holder = from; holder; holder = Object.getPrototypeOf(holder)) delete holder[name];
}
// More helpers than this take more memory than they save time. A phone has less of both.
const most = /iPhone|iPad|Android|Mobile/.test(navigator.userAgent) ? 4 : 8;
Object.defineProperty(navigator, 'hardwareConcurrency', { value: Math.min(navigator.hardwareConcurrency || 4, most) });

const SIZE = 4_049_381; // of the slicer, packed
/** What the sample comes to on a computer, without the line that names the day. */
const SAMPLE = '73fb6d9ee8f302e5c2feb23874338e64366ba13e1f168a36df207594b478bbb7';

const { Memory } = WebAssembly;
const memory = { gigas: 0, own: null };
/** The slicer asks for memory that may grow to 4 GB. A phone that does not promise so much is asked for less. */
WebAssembly.Memory = function ({ initial, shared }) {
  for (const gigas of [4, 3, 2.5, 2, 1.5, 1]) {
    try {
      memory.own = new Memory({ initial, maximum: gigas * 16384, shared });
      memory.gigas = gigas;
      return memory.own;
    } catch {
      // Then the next one.
    }
  }
  throw Object.assign(new Error('No memory for the slicer'), { why: 'memory' });
};
const megas = () => (memory.own ? Math.round(memory.own.buffer.byteLength / 1048576) : 0);

const { Worker: Thread } = self;
const helpers = [];
self.Worker = function (...how) {
  const one = new Thread(...how);
  helpers.push(one);
  return one;
};
/** Ends the helpers from here. A browser that is only told to end this thread can leave them behind, and their memory with them. */
const dismiss = () => helpers.splice(0).forEach((one) => one.terminate());
/** The page has no more use for this thread. */
let over = false;

importScripts('./orca-engine.js');

const tell = (news, ...send) => self.postMessage({ memory: megas(), ...news }, ...send);
const failed = (err) => {
  dismiss();
  tell({ step: 'failed', why: err?.why ?? (/alloc|memory/i.test(err) ? 'memory' : 'other'), error: String(err?.message ?? err).slice(0, 300), gigas: memory.gigas, threads: navigator.hardwareConcurrency });
};

if (!helper) {
  importScripts('./project.js', './gcode.js');
  self.onmessage = ({ data }) => {
    if (data !== 'end') return run(data).catch(failed);
    over = true;
    dismiss();
  };
  // Not everything that goes wrong inside the slicer's own loader comes back to the one who called it.
  self.addEventListener('unhandledrejection', (e) => failed(e.reason));
}

/** Slices a file, or the sample when there is none, and tells how far it is, from 0 to 1. */
async function run({ file }) {
  let from = performance.now();
  const took = {};
  const lap = (what) => ((took[what] = Math.round(performance.now() - from)), (from = performance.now()));

  tell({ step: 'load', done: 0 });
  const [engine, bytes] = await Promise.all([start((done) => tell({ step: 'load', done: done * 0.25 })), (file ? file.arrayBuffer() : load('../sample.3mf').then((res) => res.arrayBuffer())).then((b) => new Uint8Array(b))]);
  if (over) return dismiss();
  lap('load');

  // Two numbers in the slicer's memory. It is busy until it ends, so the page asks it to stop by writing the second into the first.
  const cells = engine.sliceCancelFlag();
  Atomics.store(cells, 1, 1);
  tell({ step: 'open', done: 0.27, cells });
  const job = openProject(engine, bytes, file?.name ?? 'sample.3mf');
  lap('open');

  let last = 0;
  const path = '/work/out.gcode';
  const out = JSON.parse(
    engine.sliceWithConfig(JSON.stringify(job.config), job.plate, path, (percent) => {
      if (percent <= last) return;
      last = percent;
      tell({ step: 'slice', done: 0.3 + (Math.min(100, percent) / 100) * 0.62 });
    }, [], 'model'),
  );
  if (out.cancelled) stop('stopped', 'Stopped');
  if (!out.success) throw new Error(out.error || 'The slicer gave up without a word');
  dismiss();
  lap('slice');

  tell({ step: 'check', done: 0.94 });
  const { node } = engine.FS.lookupPath(out.gcodePath);
  const gcode = node.contents.subarray(0, node.usedBytes);
  const check = checkGcode(gcode, job.heads);
  if (out.objectsOutside?.length) check.problems.push(`outside the plate: ${out.objectsOutside.join(', ')}`);
  const [wide, high] = [1200, 900];
  const picture = drawGcode(gcode, check.box, job.heads.map((h) => h.colour), wide, high);
  const same = file ? undefined : (await print(gcode)) === SAMPLE;
  lap('check');

  const grams = (head) => Object.values(out.filamentParts?.[head + 1] ?? {}).reduce((sum, part) => sum + part.g, 0);
  tell(
    {
      step: 'done',
      done: 1,
      picture: { wide, high, pixels: picture },
      seconds: Math.round(out.estimatedTimeSeconds),
      grams: out.totalFilamentGrams,
      heads: check.used.map((head) => ({ head: head + 1, colour: job.heads[head]?.colour, material: job.heads[head]?.material, grams: grams(head) })),
      layers: check.layers,
      changes: check.changes,
      size: check.box && [check.box.right - check.box.left, check.box.back - check.box.front, check.box.top].map((v) => +v.toFixed(1)),
      plates: job.plates,
      plate: job.plate + 1,
      colours: job.colours,
      problems: check.problems,
      warnings: (out.warnings ?? []).map((w) => (w.text ?? String(w)).trim().slice(0, 160)).slice(0, 5),
      notes: job.notes,
      bytes: gcode.length,
      same,
      took,
      gigas: memory.gigas,
      threads: navigator.hardwareConcurrency,
    },
    [picture.buffer],
  );
}

/** The slicer with the settings of the U1. */
async function start(progress) {
  // Memory that threads share, and the rules that sw.js gives this thread, come together or not at all.
  if (!self.crossOriginIsolated || !self.SharedArrayBuffer) stop('alone', self.crossOriginIsolated ? 'No memory that threads share' : 'The page is not isolated');
  const [wasm, presets] = await Promise.all([engineFile(progress), load('./presets.json').then((res) => res.json())]);
  const engine = await createOrcaEngine({
    print() {},
    printErr() {},
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(wasm, imports).then(({ instance, module }) => done(instance, module));
      return {};
    },
  });
  for (const [path, preset] of Object.entries(presets.files)) {
    const place = `/orca/system/${path}`;
    engine.FS.mkdirTree(place.slice(0, place.lastIndexOf('/')));
    engine.FS.writeFile(place, JSON.stringify(preset));
  }
  engine.FS.mkdirTree('/work');
  ask(engine, 'presetsLoad', '/orca');
  ask(engine, 'presetsSelect', JSON.stringify({ printer: PRINTER }));
  return engine;
}

async function engineFile(progress) {
  const res = await load('./orca-engine.wasm.gz');
  if (!res.ok) throw new Error(`The slicer did not arrive (${res.status})`);
  let got = 0;
  const count = new TransformStream({
    transform(piece, out) {
      got += piece.length;
      progress(Math.min(1, got / SIZE));
      out.enqueue(piece);
    },
  });
  return new Response(res.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

/** A fingerprint of the finished file from behind the line that names the day. */
async function print(gcode) {
  const line = gcode.indexOf(10, gcode.indexOf(10) + 1) + 1;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', gcode.slice(line)));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}
