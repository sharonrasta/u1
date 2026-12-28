// Made sample.3mf, the model that the trial page slices: a small planter with a spiral in two colours and a rim in two others.
//   node tools/sample.mjs sample.3mf
import { deflateRawSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const TURN = Math.PI * 2;
const FLUTES = 24;
const STEPS = 6; // a flute
const HEIGHT = 40;
const TWIST = TURN / 6;
/** Outside: flutes that wind up the wall. */
const outside = (angle, z) => 30 + 1.5 * Math.abs(Math.sin(((angle - (TWIST * z) / HEIGHT) * FLUTES) / 2)) + z * 0.05;
const INSIDE = 27;

/** A piece of a ring, closed on all sides. `lean` moves its ends along with the spiral. */
function piece(from, to, z0, z1, outer, inner, lean, rows) {
  const whole = to - from >= TURN - 1e-9;
  const columns = Math.round(((to - from) / TURN) * FLUTES * STEPS);
  const across = whole ? columns : columns + 1;
  const points = [];
  const faces = [];
  for (let r = 0; r <= rows; r++) {
    const z = z0 + ((z1 - z0) * r) / rows;
    for (let c = 0; c < across; c++) {
      const angle = from + ((to - from) * c) / columns + (lean ? (TWIST * z) / HEIGHT : 0);
      for (const radius of [outer(angle, z), inner(angle, z)]) points.push([radius * Math.cos(angle), radius * Math.sin(angle), z]);
    }
  }
  const at = (r, c, side) => (r * across + (c % across)) * 2 + side;
  const quad = (a, b, c, d) => faces.push([a, b, c], [a, c, d]);
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      quad(at(r, c, 0), at(r, c + 1, 0), at(r + 1, c + 1, 0), at(r + 1, c, 0));
      quad(at(r, c + 1, 1), at(r, c, 1), at(r + 1, c, 1), at(r + 1, c + 1, 1));
    }
    quad(at(0, c, 1), at(0, c + 1, 1), at(0, c + 1, 0), at(0, c, 0));
    quad(at(rows, c, 0), at(rows, c + 1, 0), at(rows, c + 1, 1), at(rows, c, 1));
  }
  if (!whole) {
    for (let r = 0; r < rows; r++) {
      quad(at(r, 0, 1), at(r, 0, 0), at(r + 1, 0, 0), at(r + 1, 0, 1));
      quad(at(r, columns, 0), at(r, columns, 1), at(r + 1, columns, 1), at(r + 1, columns, 0));
    }
  }
  return { points, faces };
}
/** The floor: a disc that fills the ring. */
function disc(radius, z0, z1) {
  const n = FLUTES * STEPS;
  const points = [[0, 0, z0], [0, 0, z1]];
  for (let i = 0; i < n; i++) for (const z of [z0, z1]) points.push([radius * Math.cos((TURN * i) / n), radius * Math.sin((TURN * i) / n), z]);
  const at = (i, top) => 2 + (i % n) * 2 + top;
  const faces = [];
  for (let i = 0; i < n; i++) faces.push([0, at(i + 1, 0), at(i, 0)], [1, at(i, 1), at(i + 1, 1)], [at(i, 0), at(i + 1, 0), at(i + 1, 1)], [at(i, 0), at(i + 1, 1), at(i, 1)]);
  return { points, faces };
}

const parts = [];
for (let i = 0; i < FLUTES / 3; i++) {
  const [a, b, c] = [i * 3, i * 3 + 2, i * 3 + 3].map((flute) => (flute / FLUTES) * TURN);
  parts.push({ name: 'wall', head: 1, ...piece(a, b, 0, HEIGHT, outside, () => INSIDE, true, 40) });
  parts.push({ name: 'stripe', head: 2, ...piece(b, c, 0, HEIGHT, outside, () => INSIDE, true, 40) });
}
const [BAND, TOP] = [HEIGHT + 2, HEIGHT + 5];
const rim = (_, z) => 33.5 + Math.min(1, z - HEIGHT, TOP - z) * 0.8;
parts.push({ name: 'band', head: 4, ...piece(0, TURN, HEIGHT, BAND, rim, () => INSIDE, false, 2) });
parts.push({ name: 'rim', head: 3, ...piece(0, TURN, BAND, TOP, rim, () => INSIDE, false, 3) });
parts.push({ name: 'floor', head: 1, ...disc(INSIDE, 0, 2.4) });

const n = (v) => String(+v.toFixed(4));
const mesh = ({ points, faces }, id) =>
  `<object id="${id}" type="model"><mesh><vertices>${points.map((p) => `<vertex x="${n(p[0])}" y="${n(p[1])}" z="${n(p[2])}"/>`).join('')}</vertices><triangles>${faces.map((f) => `<triangle v1="${f[0]}" v2="${f[1]}" v3="${f[2]}"/>`).join('')}</triangles></mesh></object>`;
const whole = parts.length + 1;
const COLOURS = ['#F4F1EA', '#1E6FEB', '#FF6A3D', '#FFC83D'];
const files = {
  '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>',
  '_rels/.rels': '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
  '3D/3dmodel.model': `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">Spiral planter</metadata><metadata name="Application">U1 trial page</metadata><resources>${parts.map((p, i) => mesh(p, i + 1)).join('')}<object id="${whole}" type="model"><components>${parts.map((_, i) => `<component objectid="${i + 1}"/>`).join('')}</components></object></resources><build><item objectid="${whole}" transform="1 0 0 0 1 0 0 0 1 135 135 0" printable="1"/></build></model>`,
  'Metadata/model_settings.config': `<?xml version="1.0" encoding="UTF-8"?>\n<config><object id="${whole}"><metadata key="name" value="Spiral planter"/><metadata key="extruder" value="1"/>${parts.map((p, i) => `<part id="${i + 1}" subtype="normal_part"><metadata key="name" value="${p.name}"/><metadata key="matrix" value="1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1"/><metadata key="extruder" value="${p.head}"/></part>`).join('')}</object><plate><metadata key="plater_id" value="1"/><model_instance><metadata key="object_id" value="${whole}"/><metadata key="instance_id" value="0"/></model_instance></plate></config>`,
  'Metadata/project_settings.config': JSON.stringify({ filament_colour: COLOURS, filament_type: COLOURS.map(() => 'PLA') }),
};

// A plain ZIP.
const local = [];
const list = [];
let offset = 0;
for (const [name, text] of Object.entries(files)) {
  const raw = Buffer.from(text);
  const packed = deflateRawSync(raw, { level: 9 });
  const head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0);
  head.writeUInt16LE(20, 4);
  head.writeUInt16LE(0x0800, 6);
  head.writeUInt16LE(8, 8);
  head.writeUInt32LE(0x5b210000, 10); // the same file every time: 1 September 2025
  head.writeUInt32LE(crc32(raw), 14);
  head.writeUInt32LE(packed.length, 18);
  head.writeUInt32LE(raw.length, 22);
  head.writeUInt16LE(Buffer.byteLength(name), 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(20, 4);
  head.copy(entry, 6, 4, 28);
  entry.writeUInt32LE(offset, 42);
  local.push(head, Buffer.from(name), packed);
  list.push(entry, Buffer.from(name));
  offset += 30 + Buffer.byteLength(name) + packed.length;
}
const index = Buffer.concat(list);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(Object.keys(files).length, 8);
end.writeUInt16LE(Object.keys(files).length, 10);
end.writeUInt32LE(index.length, 12);
end.writeUInt32LE(offset, 16);
writeFileSync(process.argv[2], Buffer.concat([...local, index, end]));

// Every edge has to belong to exactly two triangles, or the model has holes.
for (const { name, faces } of parts) {
  const edges = new Map();
  for (const f of faces) for (let i = 0; i < 3; i++) edges.set(`${f[i]},${f[(i + 1) % 3]}`, (edges.get(`${f[i]},${f[(i + 1) % 3]}`) ?? 0) + 1);
  for (const [edge, count] of edges) if (count !== 1 || !edges.has(edge.split(',').reverse().join())) throw new Error(`${name} is not closed`);
}
console.log(parts.length, 'parts,', parts.reduce((s, p) => s + p.faces.length, 0), 'triangles,', offset, 'bytes');
