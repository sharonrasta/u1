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

/** Everything that is needed to slice the first plate of a file. */
self.openProject = (engine, bytes, name) => {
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
  const notes = [];
  let info = JSON.parse(engine.modelInfoJson());
  const first = () => info.plates.findIndex((p) => p.objects.length && p.filaments.length);
  /** Puts the models of a plate in rows. What finds no room goes to a plate of its own. */
  const arrange = (on) => {
    ask(engine, 'arrangePlate', on, 8, 0, '{}');
    info = JSON.parse(engine.modelInfoJson());
    if (!notes.includes('arranged anew')) notes.push('arranged anew');
  };
  // Some files leave all of their models beside the plate. When only some of them lie there, they are not meant to be printed.
  if (first() < 0 && info.objects.length) arrange(0);
  const aside = info.objects.flatMap((object, o) => object.instances.flatMap((at, i) => (at.loose || !at.printable ? [[o, i]] : [])));
  if (aside.length) {
    for (const [o, i] of aside.reverse()) ask(engine, 'deleteInstance', o, i);
    info = JSON.parse(engine.modelInfoJson());
  }
  const plate = first();
  if (plate < 0) stop('empty', 'Nothing in this file can be printed');
  const theirs = JSON.parse(engine.fileConfigJson());

  // Colours can also change at a height. The slicer does not count those as colours of the plate.
  const byHeight = info.plates[plate].layerCodes.filter((c) => c.type === 'filament').map((c) => c.filament);
  const used = [...new Set([...info.plates[plate].filaments, ...byHeight])].sort((a, b) => a - b);
  const { heads, map } = chooseHeads(engine, used, theirs, plate);
  if (map.size > new Set(map.values()).size) notes.push(`${used.length} colours joined to ${new Set(map.values()).size}`);
  putOnHeads(engine, info, plate, map, notes);

  const height = +theirs.layer_height || 0.2;
  const near = LAYERS.reduce((a, b) => (Math.abs(b - height) < Math.abs(a - height) ? b : a), 0.2);
  const all = [...heads, ...Array(HEADS - heads.length).fill({ ...heads.find((h) => !h.idle), colour: '#FFFFFF' })];
  ask(engine, 'presetsSelect', JSON.stringify({ printer: PRINTER, process: `${near.toFixed(2)}mm Standard @${PRINTER}`, filaments: all.map((h) => h.material) }));
  const ours = { filament_colour: all.map((h) => h.colour).join(';'), curr_bed_type: 'Textured PEI Plate' };
  const kept = keepTheirs(engine, theirs, ours);
  const changed = Object.keys(kept);
  if (changed.length) notes.push(`kept from the author: ${changed.map((k) => `${k} ${kept[k]}`).join(', ')}`);

  if (!fits(measure(engine, plate))) arrange(plate);
  placeOnBed(engine, info, plate);
  let { config } = ask(engine, 'presetsFullConfig', JSON.stringify({ ...ours, ...kept }));
  if (used.length > 1) {
    const place = () => placeTower(measure(engine, plate), ask(engine, 'wipeTowerJson', JSON.stringify(config), plate, -1));
    let spot = place();
    if (!spot) ((arrange(plate)), (spot = place()));
    if (!spot) stop('tower', 'No room on the plate for the tower that cleans the heads');
    // Every plate of a file has its own place in these lists.
    const each = (v) => Array(info.plates.length).fill(v.toFixed(2)).join(',');
    ({ config } = ask(engine, 'presetsFullConfig', JSON.stringify({ ...ours, ...kept, wipe_tower_x: each(spot.x), wipe_tower_y: each(spot.y) })));
  }
  return { plate, plates: info.plates.length, colours: used.length, heads, config, notes };
};

// --- Colours and heads ---

/** Which head prints which of the file's colours. The U1 has four, so the most similar colours of one material are joined. */
function chooseHeads(engine, used, theirs, plate) {
  const colours = (theirs.filament_colour ?? '').split(';');
  const types = (theirs.filament_type ?? '').split(';');
  const colour = (f) => (/^#[0-9a-f]{6}/i.test(colours[f - 1]) ? colours[f - 1].slice(0, 7).toUpperCase() : '#F4F1EA');
  const type = (f) => (types[f - 1] || 'PLA').toUpperCase();
  const goes = new Map(used.map((f) => [f, f]));
  if (used.length > HEADS) {
    const share = new Map(used.map((f) => [f, 0]));
    for (const f of engine.previewMesh(plate).filaments) share.set(f, (share.get(f) ?? 0) + 1);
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
  for (const f of stay) heads[head(f) - 1] = { colour: colour(f), material: MATERIALS[type(f)] ?? MATERIALS[type(f).split(/[ -]/)[0]] ?? MATERIALS.PLA };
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

/** Gives every part, every painted face and every change at a height its head, and takes away what other printers were told. */
function putOnHeads(engine, info, plate, map, notes) {
  const { objects, layerCodes } = info.plates[plate];
  const to = (f) => map.get(f) ?? 1;
  const same = [...map].every(([f, head]) => f === head);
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
        notes.push('a part that only changes others lost its colour');
      }
      const drop = Object.keys(part.settings ?? {}).filter((key) => NOT_THEIRS.test(key));
      if (drop.length) ask(engine, 'setObjectSettings', o, i - 1, JSON.stringify(Object.fromEntries(drop.map((key) => [key, null]))));
    });
  }
  if (layerCodes.length) {
    const codes = layerCodes.filter((c) => c.type === 'filament' || c.type === 'pause').map((c) => ({ ...c, filament: to(c.filament), gcode: '' }));
    ask(engine, 'plateAction', plate, JSON.stringify({ op: 'layerCodes', codes, filaments: HEADS }));
  }
  const plain = ['curr_bed_type', 'print_sequence', 'first_layer_print_sequence', 'other_layers_print_sequence', 'other_layers_print_sequence_nums'];
  ask(engine, 'plateAction', plate, JSON.stringify({ op: 'settings', settings: Object.fromEntries(plain.map((key) => [key, null])) }));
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
function measure(engine, plate) {
  const { positions, objectTriangles } = engine.previewMesh(plate);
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

/** Moves the models of a plate together into its middle, if they would not fit where they are. */
function placeOnBed(engine, info, plate) {
  const boxes = measure(engine, plate);
  if (!boxes.length) stop('large', 'Too large for the plate');
  const all = around(boxes);
  if (all.top > BED.top) stop('large', `${Math.round(all.top)} mm high`);
  if (!fits(boxes)) stop('large', `${Math.round(all.right - all.left)} x ${Math.round(all.back - all.front)} mm on the plate`);
  // Room for the edge that some prints get.
  const edge = 5;
  if (all.left >= BED.left + edge && all.right <= BED.right - edge && all.front >= BED.front + edge && all.back <= BED.back - edge) return;
  const [dx, dy] = [(BED.left + BED.right - all.left - all.right) / 2, (BED.front + BED.back - all.front - all.back) / 2];
  for (const o of info.plates[plate].objects) {
    info.objects[o].instances.forEach((at, i) => {
      if (at.plate === plate) ask(engine, 'setInstanceTransform', o, i, JSON.stringify({ plate, offset: [at.offset[0] + dx, at.offset[1] + dy, at.offset[2]] }));
    });
  }
}

const around = (boxes) => ({
  left: Math.min(...boxes.map((b) => b.left)),
  front: Math.min(...boxes.map((b) => b.front)),
  right: Math.max(...boxes.map((b) => b.right)),
  back: Math.max(...boxes.map((b) => b.back)),
  top: Math.max(...boxes.map((b) => b.top)),
});

/** The free place nearest to the models. The slicer would put the tower wherever the file says, even beside the plate. */
function placeTower(boxes, tower) {
  if (!tower.show) return { x: 15, y: 216 };
  const CLEAR = 5;
  // Measured on finished prints: its ribs and its edge reach this far beyond what the slicer expects.
  const rim = tower.brim + 3;
  const [width, depth] = [tower.width + rim * 2, tower.depth + rim * 2];
  const all = around(boxes);
  let best = null;
  for (let left = BED.left + 1; left + width <= BED.right - 1; left += 3) {
    for (let front = BED.front + 1; front + depth <= BED.back - 1; front += 3) {
      if (boxes.some((b) => left < b.right + CLEAR && left + width > b.left - CLEAR && front < b.back + CLEAR && front + depth > b.front - CLEAR)) continue;
      const far = Math.hypot(left + width / 2 - (all.left + all.right) / 2, front + depth / 2 - (all.front + all.back) / 2);
      if (!best || far < best.far) best = { far, x: left + rim, y: front + rim };
    }
  }
  return best;
}
