// From a file to what the slicer has to know: which plate, which colours on which heads, which materials, which of the
// author's settings to keep, and where the tower stands on which the heads are cleaned. All of that is settled before it
// starts, because it says "success" to a lot that could not be printed.

const PRINTER = 'Snapmaker U1 (0.4 nozzle)';
const HEADS = 4;
/** Where the U1 can print, in millimetres. */
const BED = { left: 0.5, front: 1, right: 270.5, back: 271, top: 270 };
const LAYERS = [0.08, 0.12, 0.16, 0.2, 0.24, 0.28];
const MATERIALS = {
  'PLA-CF': 'Generic PLA-CF', 'PLA SILK': 'Generic PLA Silk', PLA: 'Generic PLA', 'PETG-CF': 'Generic PETG-CF', 'PETG-GF': 'Generic PETG-GF', PETG: 'Generic PETG',
  TPU: 'Generic TPU', ABS: 'Generic ABS', ASA: 'Generic ASA @U1 0.4 nozzle', PC: 'Generic PC', 'PA-CF': 'Generic PA-CF', PA: 'Generic PA', PCTG: 'Generic PCTG',
  PVA: 'Generic PVA', BVOH: 'Generic BVOH', 'PLA-S': 'Generic Support For PLA',
};
/** What shapes the print, and is the author's to say. */
const SHAPE = ['wall_loops', 'top_shell_layers', 'bottom_shell_layers', 'sparse_infill_density', 'sparse_infill_pattern', 'enable_support', 'support_type', 'support_style', 'support_threshold_angle', 'support_on_build_plate_only', 'raft_layers', 'brim_type', 'brim_width', 'spiral_mode', 'fuzzy_skin'];
/** What belongs to the printer, whoever changed it. */
const NOT_THEIRS = /speed|acceleration|jerk|gcode|post_process|^wipe_tower|prime_|flush|filament|line_width|compatible|timelapse|print_sequence|layer_height|initial_layer|arc_fitting|temperature|bed_type|nozzle/;

/** Ends here, with a word that the page knows. */
const stop = (why, text) => {
  throw Object.assign(new Error(text), { why });
};
/** One question to the slicer. */
const ask = (engine, what, ...args) => {
  const answer = JSON.parse(engine[what](...args));
  if (answer.ok === false) throw new Error(answer.error);
  return answer;
};

/** Everything that is needed to slice one plate of a file: the first one with something on it, or the one that is wished for. */
self.openProject = (engine, bytes, name, wish = {}) => {
  const path = `/work/model${/\.\w+$/.exec(name)?.[0].toLowerCase() ?? ''}`;
  engine.FS.writeFile(path, bytes);
  engine.clearModel();
  try {
    ask(engine, 'loadModel', path, 0, 270, 270, false, 0);
  } catch (err) {
    if (/alloc|memory/i.test(err)) throw err;
    stop('broken', err.message);
  } finally {
    engine.FS.unlink(path);
  }
  // The same places, counted from the middle of the U1's plate.
  ask(engine, 'resizePlates', 270, 270);
  let info = JSON.parse(engine.modelInfoJson());
  const printable = () => info.plates.flatMap((p, i) => (p.objects.length && p.filaments.length ? [i] : []));
  /** The triangles of one plate. They can take hundreds of megabytes, so the last ones are kept for as long as they are right, and no others. */
  let seen = null;
  const look = (p) => {
    if (seen?.plate !== p) {
      seen = null;
      seen = { plate: p, mesh: engine.previewMesh(p) };
    }
    return seen.mesh;
  };
  /** Plates on which nothing stands any more where the file had put it. */
  const anew = new Set();
  /** Puts the models of a plate in rows. What finds no room goes to a new plate behind the last. */
  const arrange = (on) => {
    const { length } = info.plates;
    const codes = info.plates[on]?.layerCodes ?? [];
    ask(engine, 'arrangePlate', on, 8, 0, '{}');
    info = JSON.parse(engine.modelInfoJson());
    seen = null;
    anew.add(on);
    for (let p = length; p < info.plates.length; p++) {
      anew.add(p);
      // What changes at a height, changes there too.
      if (codes.length) info.plates[p].layerCodes = changeAt(engine, p, codes);
    }
  };
  // Some files leave all of their models beside the plate. When only some of them lie there, they are not meant to be printed.
  if (!printable().length && info.objects.length) arrange(0);
  const aside = info.objects.flatMap((object, o) => object.instances.flatMap((at, i) => (at.loose || !at.printable ? [[o, i]] : [])));
  if (aside.length) {
    for (const [o, i] of aside.reverse()) ask(engine, 'deleteInstance', o, i);
    info = JSON.parse(engine.modelInfoJson());
  }
  // Done for all plates, whichever is wished for, so that their numbers mean the same every time. A model that is too large by itself stays.
  for (const p of printable()) {
    if (surelyFits(info, p)) continue;
    const boxes = measure(look(p));
    if (!fits(boxes) && boxes.every((box) => fits([box]))) arrange(p);
  }
  const at = Math.min(Math.max(1, wish.plate ?? 1), printable().length);
  const plate = printable()[at - 1];
  if (plate === undefined) stop('empty', 'Nothing in this file can be printed');
  const theirs = JSON.parse(engine.fileConfigJson());

  // Colours can also change at a height. The slicer does not count those as colours of the plate.
  const byHeight = info.plates[plate].layerCodes.filter((c) => c.type === 'filament').map((c) => c.filament);
  const used = [...new Set([...info.plates[plate].filaments, ...byHeight])].sort((a, b) => a - b);
  const { heads, map } = chooseHeads(used, theirs, look(plate), wish.plain);
  const heights = info.plates[plate].layerCodes.filter((c) => c.type === 'filament').map((c) => ({ z: c.z, head: map.get(c.filament) })).sort((a, b) => a.z - b.z);
  const lost = putOnHeads(engine, info, plate, map);

  const height = +theirs.layer_height || 0.2;
  const near = LAYERS.reduce((a, b) => (Math.abs(b - height) < Math.abs(a - height) ? b : a), 0.2);
  const all = [...heads, ...Array(HEADS - heads.length).fill({ ...heads.find((h) => !h.idle), colour: '#FFFFFF' })];
  ask(engine, 'presetsSelect', JSON.stringify({ printer: PRINTER, process: `${near.toFixed(2)}mm Standard @${PRINTER}`, filaments: all.map((h) => h.material) }));
  // The printer shows the second of these two, which is made for spools with several colours.
  const colours = all.map((h) => h.colour).join(';');
  const ours = { filament_colour: colours, filament_multi_colors: colours, curr_bed_type: 'Textured PEI Plate' };
  const kept = keepTheirs(engine, theirs, ours);
  if (wish.supports !== undefined) kept.enable_support = wish.supports ? '1' : '0';

  const shift = (dx, dy) => move(engine, info, plate, look(plate), dx, dy);
  placeOnBed(look(plate), shift);
  const full = (more) => ask(engine, 'presetsFullConfig', JSON.stringify({ ...ours, ...kept, ...more })).config;
  let config = full();
  if (used.length > 1) {
    const place = () => {
      const found = placeTower(look(plate), ask(engine, 'wipeTowerJson', JSON.stringify(config), plate, -1));
      if (found?.dx || found?.dy) shift(found.dx, found.dy);
      return found;
    };
    let spot = place();
    if (!spot) {
      // The usual tower is square, and its walls hold it by themselves. A plain one takes much less room.
      kept.wipe_tower_wall_type = 'rectangle';
      config = full();
      spot = place();
    }
    if (!spot) {
      // In rows they may leave more room. But none of them may go to another plate, because there it would be forgotten.
      const { length } = measure(look(plate));
      arrange(plate);
      spot = measure(look(plate)).length === length && place();
    }
    if (!spot) stop('tower', 'No room on the plate for the tower that cleans the heads');
    // Every plate of a file has its own place in these lists.
    const each = (v) => Array(info.plates.length).fill(v.toFixed(2)).join(',');
    config = full({ wipe_tower_x: each(spot.x), wipe_tower_y: each(spot.y) });
  }
  const { positions, filaments } = look(plate);
  for (let i = 0; i < filaments.length; i++) filaments[i] = map.get(filaments[i]) ?? filaments[i];
  return { mesh: { positions, filaments }, heights, arranged: anew.has(plate), lost, plate, at, plates: printable().length, colours: used.length, heads, config, supports: config.enable_support === '1', kept: Object.entries(kept).map((pair) => pair.join(' ')) };
};

// --- Colours and heads ---

/** Which head prints which of the file's colours. The U1 has four, so the most similar colours of one material are joined. */
function chooseHeads(used, theirs, mesh, plain) {
  const colours = (theirs.filament_colour ?? '').split(';');
  const types = (theirs.filament_type ?? '').split(';');
  const colour = (f) => ([colours[f - 1], plain?.colour].find((c) => /^#[0-9a-f]{6}/i.test(c)) ?? '#F4F1EA').slice(0, 7).toUpperCase();
  const type = (f) => (types[f - 1] || plain?.material || 'PLA').toUpperCase();
  const known = (name) => [name, name.split(/[ -]/)[0]].find((n) => MATERIALS[n]) ?? 'PLA';
  const goes = new Map(used.map((f) => [f, f]));
  if (used.length > HEADS) {
    const share = new Map(used.map((f) => [f, 0]));
    for (const f of mesh.filaments) share.set(f, (share.get(f) ?? 0) + 1);
    const left = [...used];
    while (left.length > HEADS) {
      let best = { far: Infinity };
      for (const a of left) for (const b of left) {
        const far = a < b ? difference(colour(a), colour(b)) + (type(a) === type(b) ? 0 : 1000) : Infinity;
        if (far < best.far) best = { far, a, b };
      }
      const [stays, gone] = share.get(best.a) >= share.get(best.b) ? [best.a, best.b] : [best.b, best.a];
      share.set(stays, share.get(stays) + share.get(gone));
      left.splice(left.indexOf(gone), 1);
      for (const [f, to] of goes) if (to === gone) goes.set(f, stays);
    }
  }
  const stay = [...new Set(goes.values())].sort((a, b) => a - b);
  // Whoever chose colours one to four already may keep them where they are.
  const asTheyAre = stay.every((f) => f <= HEADS);
  const head = (f) => (asTheyAre ? f : stay.indexOf(f) + 1);
  const heads = [];
  for (const f of stay) heads[head(f) - 1] = { colour: colour(f), type: known(type(f)), material: MATERIALS[known(type(f))] };
  const last = heads.length;
  for (let i = 0; i < last; i++) heads[i] ??= { ...heads.find(Boolean), idle: true };
  return { heads, map: new Map([...goes].map(([f, to]) => [f, head(to)])) };
}

/** How different two colours look. */
function difference(a, b) {
  const [p, q] = [a, b].map((hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
    const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  });
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Gives every part, every painted face and every change at a height its head, and takes away what other printers were told. True when a colour was lost on the way. */
function putOnHeads(engine, info, plate, map) {
  const { objects, layerCodes } = info.plates[plate];
  const to = (f) => map.get(f) ?? 1;
  const same = [...map].every(([f, head]) => f === head);
  let lost = false;
  if (!same && objects.some((o) => info.objects[o].volumes.some((v) => v.painted))) {
    // This also paints what has no paint yet, with the colour that its part had, so it comes before the parts change.
    ask(engine, 'remapPaint', JSON.stringify(objects), JSON.stringify(Array.from({ length: Math.max(...map.keys()) }, (_, i) => map.get(i + 1) ?? i + 1)));
  }
  for (const o of objects) {
    const object = info.objects[o];
    if (!same) ask(engine, 'setExtruder', o, -1, to(object.extruder || 1));
    [object, ...object.volumes].forEach((part, i) => {
      if (!same && part.kind === 'part') ask(engine, 'setExtruder', o, i - 1, to(part.extruder));
      if (!same && part.kind === 'modifier') {
        // The slicer does not say which colour such a part gives to what it touches.
        ask(engine, 'setExtruder', o, i - 1, 0);
        lost = true;
      }
      const drop = Object.keys(part.settings ?? {}).filter((key) => NOT_THEIRS.test(key));
      if (drop.length) ask(engine, 'setObjectSettings', o, i - 1, JSON.stringify(Object.fromEntries(drop.map((key) => [key, null]))));
    });
  }
  if (layerCodes.length) changeAt(engine, plate, layerCodes.map((c) => ({ ...c, filament: to(c.filament) })));
  const plain = ['curr_bed_type', 'print_sequence', 'first_layer_print_sequence', 'other_layers_print_sequence', 'other_layers_print_sequence_nums'];
  ask(engine, 'plateAction', plate, JSON.stringify({ op: 'settings', settings: Object.fromEntries(plain.map((key) => [key, null])) }));
  return lost;
}

/** Tells a plate at which heights another filament comes, or the print waits. Whatever else other printers do there is left out. */
function changeAt(engine, plate, all) {
  const codes = all.filter((c) => c.type === 'filament' || c.type === 'pause').map((c) => ({ ...c, gcode: '' }));
  ask(engine, 'plateAction', plate, JSON.stringify({ op: 'layerCodes', codes, filaments: Math.max(HEADS, ...codes.map((c) => c.filament)) }));
  return codes;
}

// --- The author's settings ---

/** The shape of the print, and whatever else the author changed that is not the printer's business. */
function keepTheirs(engine, theirs, ours) {
  const [changed = ''] = (theirs.different_settings_to_system ?? '').replaceAll('"', '').split(';;');
  const kept = {};
  for (const key of new Set([...SHAPE, ...changed.split(';')])) {
    const value = theirs[key];
    if (typeof value !== 'string' || value === '' || value === 'nil' || NOT_THEIRS.test(key)) continue;
    // Newer versions of other slicers write -1 for "decide yourself", which this one does not know.
    if (/^-/.test(value) && !/compensation/.test(key)) continue;
    if (key.startsWith('support_') && theirs.enable_support !== '1') continue;
    kept[key] = value;
  }
  const height = +theirs.layer_height;
  if (height >= LAYERS[0] && height <= LAYERS.at(-1) && (theirs.nozzle_diameter ?? '0.4').startsWith('0.4')) kept.layer_height = theirs.layer_height;
  const errors = (more) => ask(engine, 'presetsFullConfig', JSON.stringify({ ...ours, ...more })).errors.length;
  if (errors(kept)) for (const [key, value] of Object.entries(kept)) if (errors({ [key]: value })) delete kept[key];
  // Only what is different from the U1's own settings is worth a word.
  const { config } = ask(engine, 'presetsFullConfig', JSON.stringify(ours));
  for (const [key, value] of Object.entries(kept)) if (config[key] === value) delete kept[key];
  return kept;
}

// --- Places on the plate ---

/** Where each model of a plate stands, and how high it is. */
function measure({ positions, objectTriangles }) {
  const boxes = [];
  let at = 0;
  for (const triangles of objectTriangles) {
    const box = { left: Infinity, front: Infinity, right: -Infinity, back: -Infinity, top: 0 };
    for (const end = at + triangles * 9; at < end; at += 3) {
      const [x, y, z] = [positions[at], positions[at + 1], positions[at + 2]];
      if (x < box.left) box.left = x;
      if (x > box.right) box.right = x;
      if (y < box.front) box.front = y;
      if (y > box.back) box.back = y;
      if (z > box.top) box.top = z;
    }
    if (triangles) boxes.push(box);
  }
  return boxes;
}

const fits = (boxes) => {
  const all = around(boxes);
  return all.right - all.left <= BED.right - BED.left && all.back - all.front <= BED.back - BED.front;
};

/** Room for the brim that some prints get. */
const EDGE = 5;

/** Told without looking at the triangles: true only when it fits however each part is turned. */
function surelyFits(info, plate) {
  const boxes = info.objects.flatMap(({ size, instances }) => {
    const reach = Math.hypot(size[0], size[1]) / 2;
    return instances.filter((at) => at.plate === plate).map(({ offset: [x, y] }) => ({ left: x - reach, right: x + reach, front: y - reach, back: y + reach, top: 0 }));
  });
  return boxes.length > 0 && fits(boxes);
}

/** Moves the models of a plate together into its middle, if they would not fit where they are. */
function placeOnBed(mesh, shift) {
  const boxes = measure(mesh);
  if (!boxes.length) stop('large', 'Too large for the plate');
  const all = around(boxes);
  if (all.top > BED.top) stop('large', `${Math.round(all.top)} mm high`);
  if (!fits(boxes)) stop('large', `${Math.round(all.right - all.left)} x ${Math.round(all.back - all.front)} mm on the plate`);
  if (all.left >= BED.left + EDGE && all.right <= BED.right - EDGE && all.front >= BED.front + EDGE && all.back <= BED.back - EDGE) return;
  shift((BED.left + BED.right - all.left - all.right) / 2, (BED.front + BED.back - all.front - all.back) / 2);
}

/** Moves everything on a plate together, and its triangles here along with it. */
function move(engine, info, plate, { positions }, dx, dy) {
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] += dx;
    positions[i + 1] += dy;
  }
  for (const o of info.plates[plate].objects) {
    for (const [i, at] of info.objects[o].instances.entries()) {
      if (at.plate !== plate) continue;
      at.offset = [at.offset[0] + dx, at.offset[1] + dy, at.offset[2]];
      ask(engine, 'setInstanceTransform', o, i, JSON.stringify({ plate, offset: at.offset }));
    }
  }
}

const around = (boxes) => ({
  left: Math.min(...boxes.map((b) => b.left)),
  front: Math.min(...boxes.map((b) => b.front)),
  right: Math.max(...boxes.map((b) => b.right)),
  back: Math.max(...boxes.map((b) => b.back)),
  top: Math.max(...boxes.map((b) => b.top)),
});

/**
 * The free place for the tower that is nearest to the models. The slicer would put it wherever the file says, even beside the
 * plate. When there is none, all models move aside together, as little as it takes: `dx` and `dy` tell how far.
 */
function placeTower(mesh, tower) {
  if (!tower.show) return { x: 15, y: 216 };
  const CLEAR = 5;
  // Measured on finished prints: its ribs and its edge reach this far beyond what the slicer expects.
  const rim = tower.brim + 3;
  const [width, depth] = [tower.width + rim * 2, tower.depth + rim * 2];
  const all = around(measure(mesh));
  const isTaken = ground(mesh);
  const aside = [0, BED.left + EDGE - all.left, BED.right - EDGE - all.right].flatMap((dx) => [0, BED.front + EDGE - all.front, BED.back - EDGE - all.back].map((dy) => ({ dx, dy, far: Math.hypot(dx, dy) })));
  for (const { dx, dy } of aside.sort((a, b) => a.far - b.far)) {
    let best = null;
    for (let left = BED.left + 1; left + width <= BED.right - 1; left += 3) {
      for (let front = BED.front + 1; front + depth <= BED.back - 1; front += 3) {
        const far = Math.hypot(left + width / 2 - dx - (all.left + all.right) / 2, front + depth / 2 - dy - (all.front + all.back) / 2);
        if (best?.far <= far || isTaken(left - dx - CLEAR, front - dy - CLEAR, left - dx + width + CLEAR, front - dy + depth + CLEAR)) continue;
        best = { far, x: left + rim, y: front + rim, dx, dy };
      }
    }
    if (best) return best;
  }
  return null;
}

/** Tells whether there is anything of the models above a part of the plate. A ring leaves its middle free, and a round one its corners. */
function ground({ positions }) {
  const SIZE = 272; // square millimetres, a little more than the plate
  const into = (v) => Math.min(SIZE, Math.max(0, v));
  const taken = new Int32Array((SIZE + 1) * (SIZE + 1));
  const at = (x, y) => (y + 1) * (SIZE + 1) + x + 1;
  // How far a triangle reaches to both sides within one strip. There can be millions of them, so nothing is made for each.
  let from = 0;
  let to = 0;
  const reach = (x) => {
    if (x < from) from = x;
    if (x > to) to = x;
  };
  const edge = (ax, ay, bx, by, low) => {
    if (ay >= low && ay <= low + 1) reach(ax);
    if (ay < low !== by < low) reach(ax + ((low - ay) / (by - ay)) * (bx - ax));
    if (ay < low + 1 !== by < low + 1) reach(ax + ((low + 1 - ay) / (by - ay)) * (bx - ax));
  };
  for (let i = 0; i < positions.length; i += 9) {
    const x0 = positions[i];
    const y0 = positions[i + 1];
    const x1 = positions[i + 3];
    const y1 = positions[i + 4];
    const x2 = positions[i + 6];
    const y2 = positions[i + 7];
    const last = into(Math.ceil(Math.max(y0, y1, y2)));
    for (let row = into(Math.floor(Math.min(y0, y1, y2))); row < last; row++) {
      from = Infinity;
      to = -Infinity;
      edge(x0, y0, x1, y1, row);
      edge(x1, y1, x2, y2, row);
      edge(x2, y2, x0, y0, row);
      for (let col = into(Math.floor(from)), end = into(Math.ceil(to)); col < end; col++) taken[at(col, row)] = 1;
    }
  }
  // Every field becomes the sum of all that are left of it and in front of it, and then four of them answer for any rectangle.
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) taken[at(x, y)] += taken[at(x - 1, y)] + taken[at(x, y - 1)] - taken[at(x - 1, y - 1)];
  return (left, front, right, back) => {
    const [x0, y0, x1, y1] = [into(Math.floor(left)), into(Math.floor(front)), into(Math.ceil(right)), into(Math.ceil(back))];
    return taken[at(x1 - 1, y1 - 1)] - taken[at(x0 - 1, y1 - 1)] - taken[at(x1 - 1, y0 - 1)] + taken[at(x0 - 1, y0 - 1)] > 0;
  };
}
