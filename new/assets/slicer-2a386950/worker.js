// The slicer, on a thread of its own: Snapmaker Orca 2.4.3, built for browsers by the project Cloud Slicer (see NOTICE.txt).
//
// It gets a file and gives back what the printer needs, and that is all that it has to do with the page that starts it. What
// runs here must not reach what that page keeps, any other site or the printer. sw.js gives this thread rules of its own:
// nothing but files that are public anyway. What could keep something or send it away is also taken from it here, before any
// code of the slicer is loaded.

const load = self.fetch.bind(self);

/** What every thread of the slicer does without. More helpers than `most` take more memory than they save time. */
function bare(most) {
  for (const [from, names] of [
    [self, ['fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'RTCPeerConnection', 'BroadcastChannel', 'indexedDB', 'caches', 'cookieStore', 'Notification']],
    [navigator, ['storage', 'serviceWorker', 'locks', 'usb', 'serial', 'hid', 'sendBeacon']],
  ]) {
    for (const name of names) for (let holder = from; holder; holder = Object.getPrototypeOf(holder)) delete holder[name];
  }
  const have = navigator.hardwareConcurrency || 4;
  Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: Math.min(have, most) });
}
/** A phone has less of both. */
let most = /iPhone|iPad|Android|Mobile/.test(navigator.userAgent) ? 4 : 8;
bare(most);

const ENGINE = '../orca-engine-b1dae886.wasm.gz';
const SIZE = 4_049_381;

const { Memory } = WebAssembly;
const memory = { gigas: 0, own: null };
/** The slicer asks for memory that may grow to 4 GB. A phone that does not promise so much is asked for less. */
WebAssembly.Memory = function ({ initial, shared }) {
  for (const gigas of [4, 3, 2.5, 2, 1.5, 1].filter((g) => most > 1 || g <= 2)) {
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

/**
 * The slicer opens its helpers all at once, by the address of this file. In WebKit, threads that load something at the same
 * time from behind a service worker can fail without a word (bug 322883). So they get their code from here, and load nothing.
 */
let theirs = '';
const helpers = [];
const { Worker: Thread } = self;
self.Worker = function (_, how) {
  const one = new Thread(theirs, how);
  helpers.push(one);
  return one;
};
/** Ends the helpers from here. A browser that is only told to end this thread can leave them behind, and their memory with them. */
const dismiss = () => helpers.splice(0).forEach((one) => one.terminate());
/** The page has no more use for this thread. */
let over = false;

importScripts('./orca-engine.js', './project.js', './gcode.js');

const tell = (news, ...send) => self.postMessage({ memory: megas(), ...news }, ...send);
const failed = (err) => {
  dismiss();
  tell({ step: 'failed', why: err?.why ?? (/alloc|memory/i.test(err) ? 'memory' : 'other'), error: String(err?.message ?? err).slice(0, 300), gigas: memory.gigas, threads: navigator.hardwareConcurrency });
};
self.onmessage = ({ data }) => {
  if (data !== 'end') return run(data).catch(failed);
  over = true;
  dismiss();
};
// Not everything that goes wrong inside the slicer's own loader comes back to the one who called it.
self.addEventListener('unhandledrejection', (e) => failed(e.reason));

/**
 * Slices one plate of a file, and tells how far it is, from 0 to 1.
 *
 * @param {{file: Blob, name: string, plate?: number, supports?: boolean, plain?: {material: string, colour: string}, small?: boolean}} wish
 *   `plate` counts from 1, over those with something on them. `supports` goes before what the file says. `plain` is for a file
 *   that says nothing about its material. `small` takes less memory and more time.
 */
async function run({ file, name, small, ...wish }) {
  if (small) bare((most = 1));
  let from = performance.now();
  const took = {};
  const lap = (what) => ((took[what] = Math.round(performance.now() - from)), (from = performance.now()));

  tell({ step: 'load', done: 0 });
  const [engine, bytes] = await Promise.all([start((done) => tell({ step: 'load', done: done * 0.22 })), file.arrayBuffer().then((b) => new Uint8Array(b))]);
  if (over) return dismiss();
  lap('load');

  // Two numbers in the slicer's memory. It is busy until it ends, so the page asks it to stop by writing the second into the first.
  const cells = engine.sliceCancelFlag();
  Atomics.store(cells, 1, 1);
  tell({ step: 'open', done: 0.24, cells });
  const job = openProject(engine, bytes, name, wish);
  const colours = job.heads.map((h) => h.colour);
  lap('open');
  // The model itself, long before anything of it is sliced. Its triangles are not needed any more after that.
  const early = drawMesh(job.mesh, colours, WIDE, HIGH, job.heights);
  job.mesh = null;
  tell({ step: 'slice', done: 0.3, picture: await png(early, WIDE, HIGH) });
  if (over) return dismiss();

  let last = 0;
  const out = JSON.parse(
    engine.sliceWithConfig(JSON.stringify(job.config), job.plate, '/work/out.gcode', (percent) => {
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
  // One that the printer could not print is worth nothing to anybody.
  if (check.problems.length) stop('unfit', check.problems.join('; '));
  const picture = await png(drawGcode(gcode, check.box, colours, WIDE, HIGH), WIDE, HIGH);
  const head = await pictures(drawGcode(gcode, check.box, colours, 600, 600), 600);
  lap('check');

  const parts = (h) => Object.values(out.filamentParts?.[h + 1] ?? {}).reduce((sum, part) => sum + part.g, 0);
  // Its memory goes along with it. What it may stand in is a little larger than the file.
  const whole = gcode.buffer instanceof ArrayBuffer ? gcode : gcode.slice();
  const words = (out.warnings ?? []).map((w) => (w.text ?? String(w)).trim().slice(0, 200));
  tell(
    {
      step: 'done',
      done: 1,
      picture,
      gcode: { memory: whole.buffer, from: whole.byteOffset, size: whole.length, split: afterHeader(whole), pictures: head },
      seconds: Math.round(out.estimatedTimeSeconds),
      grams: out.totalFilamentGrams,
      filaments: check.used.map((h) => ({ head: h, colour: colours[h], material: job.heads[h].type, grams: parts(h) })),
      layers: check.layers,
      changes: check.changes,
      plate: job.at,
      plates: job.plates,
      colours: job.colours,
      supports: job.supports,
      // The slicer's own words for what would be printed into the air.
      hanging: !job.supports && words.some((w) => /floating|overhang|support generation/i.test(w)),
      arranged: job.arranged,
      lost: job.lost,
      kept: job.kept,
      warnings: words.slice(0, 5),
      took,
      gigas: memory.gigas,
      threads: navigator.hardwareConcurrency,
    },
    [whole.buffer],
  );
}

const [WIDE, HIGH] = [1200, 900];

/** The slicer with the settings of the U1. */
async function start(progress) {
  // Memory that threads share, and the rules that sw.js gives this thread, come together or not at all.
  if (!self.crossOriginIsolated || !self.SharedArrayBuffer) stop('alone', self.crossOriginIsolated ? 'No memory that threads share' : 'The page is not isolated');
  const file = async (name) => {
    const res = await load(name).catch((err) => stop('net', `${name}: ${err.message}`));
    return res.ok ? res : stop('net', `${name}: ${res.status}`);
  };
  const [wasm, code, presets] = await Promise.all([file(ENGINE).then((res) => unpacked(res, progress)), file('./orca-engine.js').then((res) => res.text()), file('./presets.json').then((res) => res.json())]);
  theirs = URL.createObjectURL(new Blob([`(${bare})(${most});\n`, code], { type: 'text/javascript' }));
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

async function unpacked(res, progress) {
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
