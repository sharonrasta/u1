// Reads what a downloaded model file says about itself: its picture, the printer it was prepared for, plates and colours.
// Everything happens in the phone. Of a large file only the few parts that are needed are read.

const words = new TextDecoder();

/**
 * @typedef {{kind: '3mf' | 'stl' | 'other', name: string, size: number, picture?: Blob, printer?: string, app?: string,
 *   plates?: number, colours?: string[], sliced?: boolean, shape?: boolean, triangles?: number, box?: number[]}} Model
 */

/** @param {File} file @returns {Promise<Model>} */
export async function readModel(file) {
  const start = new DataView(await file.slice(0, 84).arrayBuffer());
  const plain = { name: file.name.replace(/(\.gcode)?\.\w+$/i, ''), size: file.size };
  if (start.byteLength >= 4 && start.getUint32(0, true) === 0x04034b50) return { ...plain, ...(await read3mf(await openZip(file))) };
  if (/\.stl$/i.test(file.name)) return { ...plain, kind: 'stl', shape: true, ...(await measure(file, start)) };
  return { ...plain, kind: 'other' };
}

// --- 3MF: a ZIP with the shapes, the settings and pictures ---

async function read3mf(zip) {
  const names = [...zip.keys()];
  // Some files hold only what one printer needs, and no shapes at all.
  const main = names.find((n) => /^3D\/[^/]+\.model$/i.test(n));
  if (!main && !zip.has('Metadata/project_settings.config')) return { kind: 'other' };
  /** The shapes can be huge. What the file says about itself stands before them. */
  const head = main ? words.decode(await zip.get(main).bytes(262_144)) : '';
  const about = (key) => unescape(head.match(new RegExp(`<metadata[^>]*name="${key}"[^>]*>([^<]*)<`))?.[1] ?? '').trim();
  const part = async (name) => (zip.has(name) ? words.decode(await zip.get(name).bytes()) : '');

  const model = { kind: '3mf' };
  if (about('Title')) model.name = about('Title');
  if (about('Application')) model.app = about('Application');
  model.sliced = names.some((n) => /^Metadata\/.+\.gcode$/i.test(n));
  model.shape = /<(vertices|mesh)\b/.test(head) || names.some((n) => /^3D\/Objects\/.+\.model$/i.test(n));

  const settings = await part('Metadata/project_settings.config');
  if (settings) {
    const all = JSON.parse(settings);
    model.printer = [all.printer_model].flat()[0] || undefined;
    model.colours = [all.filament_colour ?? []].flat();
  } else {
    // PrusaSlicer and its kin write lines instead: "; printer_model = MK4S".
    const lines = await part('Metadata/Slic3r_PE.config');
    const line = (key) => lines.match(new RegExp(`^; ${key} = (.+)$`, 'm'))?.[1].trim();
    model.printer = line('printer_model');
    model.colours = (line('extruder_colour') ?? line('filament_colour') ?? '').split(';').filter(Boolean);
  }
  model.colours = model.colours.map((c) => c.trim().slice(0, 7)).filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  model.plates = (await part('Metadata/model_settings.config')).match(/<plate>/g)?.length || 1;

  const picture = ['Metadata/plate_1.png', 'Metadata/thumbnail.png'].find((n) => zip.has(n)) ?? names.find((n) => /thumbnail[^/]*\.png$/i.test(n));
  if (picture) model.picture = new Blob([await zip.get(picture).bytes()], { type: 'image/png' });
  return model;
}

const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (name ? (SIGNS[name] ?? all) : String.fromCodePoint(hex ? parseInt(hex, 16) : +dec)));

// --- ZIP ---

/** The parts of a ZIP by name. Only the list at its end is read here. */
async function openZip(file) {
  const view = async (from, length) => new DataView(await file.slice(from, from + length).arrayBuffer());
  const back = Math.min(file.size, 65_557);
  const tail = await view(file.size - back, back);
  let end = back - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('The file is cut off');
  let [count, length, from] = [tail.getUint16(end + 10, true), tail.getUint32(end + 12, true), tail.getUint32(end + 16, true)];
  if (end >= 20 && tail.getUint32(end - 20, true) === 0x07064b50) {
    const large = await view(Number(tail.getBigUint64(end - 12, true)), 56);
    [count, length, from] = [32, 40, 48].map((at) => Number(large.getBigUint64(at, true)));
  }
  const list = await view(from, length);
  const parts = new Map();
  for (let i = 0, at = 0; i < count && at + 46 <= list.byteLength && list.getUint32(at, true) === 0x02014b50; i++) {
    const [name, extra, note] = [28, 30, 32].map((o) => list.getUint16(at + o, true));
    const part = { packed: list.getUint32(at + 20, true), size: list.getUint32(at + 24, true), start: list.getUint32(at + 42, true) };
    // Sizes that do not fit into four bytes stand behind the name, in this order, and only those that do not fit.
    for (let e = at + 46 + name; e + 4 <= at + 46 + name + extra; e += 4 + list.getUint16(e + 2, true)) {
      if (list.getUint16(e, true) !== 1) continue;
      let field = e + 4;
      for (const key of ['size', 'packed', 'start']) if (part[key] === 0xffffffff) ((part[key] = Number(list.getBigUint64(field, true))), (field += 8));
    }
    const method = list.getUint16(at + 10, true);
    parts.set(words.decode(new Uint8Array(list.buffer, at + 46, name)).replace(/^\//, ''), { size: part.size, bytes: (limit) => unpack(file, part, method, limit) });
    at += 46 + name + extra + note;
  }
  return parts;
}

/** One part, or its beginning. Nothing that is needed here is larger than 64 MB. */
async function unpack(file, { packed, start }, method, limit = 64 * 1024 * 1024) {
  if (method !== 0 && method !== 8) throw new Error('Packed in an unknown way');
  const head = new DataView(await file.slice(start, start + 30).arrayBuffer());
  const from = start + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const stream = file.slice(from, from + packed).stream();
  const reader = (method === 8 ? stream.pipeThrough(new DecompressionStream('deflate-raw')) : stream).getReader();
  const pieces = [];
  let length = 0;
  while (length < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    pieces.push(value);
    length += value.length;
  }
  reader.cancel().catch(() => {});
  return new Uint8Array(await new Blob(pieces).arrayBuffer());
}

// --- STL: nothing but triangles ---

/** How many triangles, and how large in millimetres. Written as text, a file says neither without being read to its end. */
async function measure(file, start) {
  const triangles = start.byteLength >= 84 ? start.getUint32(80, true) : 0;
  if (!triangles || file.size !== 84 + triangles * 50) return {};
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  const AT_ONCE = 100_000;
  for (let i = 0; i < triangles; i += AT_ONCE) {
    const some = new DataView(await file.slice(84 + i * 50, 84 + Math.min(triangles, i + AT_ONCE) * 50).arrayBuffer());
    for (let t = 0; t < some.byteLength; t += 50) {
      for (let v = 12; v < 48; v += 4) {
        const value = some.getFloat32(t + v, true);
        const axis = (v >> 2) % 3;
        if (value < low[axis]) low[axis] = value;
        if (value > high[axis]) high[axis] = value;
      }
    }
  }
  return { triangles, box: high.map((h, axis) => h - low[axis]) };
}
