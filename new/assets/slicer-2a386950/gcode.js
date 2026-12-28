// Reads the finished G-code: first to see that the U1 could really print it, then for pictures of what will come out. It can
// be a hundred megabytes, so it is read byte by byte, without ever making text of it. Loaded after project.js.

/** What the slicer calls the lines that it prints. Of the model, its inside is not drawn, and neither is what only helps. */
const PARTS = {
  'Outer wall': 'seen', 'Inner wall': 'seen', 'Overhang wall': 'seen', 'Top surface': 'seen', 'Bottom surface': 'seen', 'Internal solid infill': 'seen', 'Gap infill': 'seen', Bridge: 'seen',
  'Internal Bridge': 'inside', 'Sparse infill': 'inside', Ironing: 'inside',
};
const letters = (text) => new TextEncoder().encode(text);
const latin = new TextDecoder('latin1');
const [TYPE, WIDTH, HEIGHT, LAYER] = [';TYPE:', ';WIDTH:', ';HEIGHT:', ';LAYER_CHANGE'].map(letters);

/** Goes through the file and tells what the printer does: `on.line` for everything that it prints, `on.heat` for temperatures, `on.jump` where a line ends. */
function follow(bytes, on) {
  const end = bytes.length;
  let [x, y, z, head, layer, width, height, part] = [0, 0, 0, 0, 0, 0.42, 0.2, ''];
  let added = false; // Positions count from the last one, not from the corner of the bed.
  let at = 0;
  const is = (word) => {
    for (let i = 0; i < word.length; i++) if (bytes[at + i] !== word[i]) return false;
    return true;
  };
  /** The number at `at`, which ends behind it. */
  const number = () => {
    let [value, scale, minus] = [0, 0, false];
    for (; at < end; at++) {
      const c = bytes[at];
      if (c >= 48 && c <= 57) ((value = value * 10 + c - 48), (scale *= 10));
      else if (c === 46) scale = 1;
      else if (c === 45) minus = true;
      else break;
    }
    return (minus ? -value : value) / (scale || 1);
  };
  /** The rest of the line, up to a note. A copy, because text cannot be made of memory that threads share. */
  const rest = () => {
    let to = at;
    while (to < end && bytes[to] !== 10 && bytes[to] !== 59) to++;
    return latin.decode(bytes.slice(at, to)).trim();
  };
  while (at < end) {
    const c = bytes[at];
    const digit = bytes[at + 1] - 48;
    if (c === 71 && digit >= 0 && digit <= 3 && bytes[at + 2] === 32) {
      let [toX, toY, toZ, out] = [x, y, z, 0];
      for (at += 3; at < end && bytes[at] !== 10 && bytes[at] !== 59; ) {
        const key = bytes[at++];
        if (key === 88) toX = number() + (added ? x : 0);
        else if (key === 89) toY = number() + (added ? y : 0);
        else if (key === 90) toZ = number() + (added ? z : 0);
        else if (key === 69) out = number();
      }
      if (layer) {
        if (out > 0 && (toX !== x || toY !== y)) on.line(x, y, toX, toY, toZ, head, part, width, height);
        else on.jump?.();
      }
      [x, y, z] = [toX, toY, toZ];
    } else if (c === 59) {
      if (is(WIDTH)) ((at += WIDTH.length), (width = number()));
      else if (is(HEIGHT)) ((at += HEIGHT.length), (height = number()));
      else if (is(TYPE)) ((at += TYPE.length), on.jump?.(), (part = rest()));
      else if (is(LAYER)) ((layer += 1), on.jump?.());
    } else if (c === 84 && digit >= 0 && digit <= 9) {
      at += 1;
      const next = number();
      if (next !== head && layer) on.change?.(next);
      head = next;
      on.jump?.();
    } else if (c === 71 || c === 77) {
      const word = rest();
      if (word === 'G90') added = false;
      else if (word === 'G91') added = true;
      const [, what, where, much] = /^M(104|109|140|190)(?: T(\d+))? S(\d+)/.exec(word) ?? [];
      if (what) on.heat?.(what[1] === '0' ? 'head' : 'bed', +(where ?? head), +much);
    }
    at = bytes.indexOf(10, at) + 1 || end;
  }
  return layer;
}

/** Everything that would keep the U1 from printing it, and where the model stands. */
self.checkGcode = (bytes, heads) => {
  const problems = [];
  const box = { left: Infinity, front: Infinity, right: -Infinity, back: -Infinity, top: 0 };
  const printed = [0, 0, 0, 0];
  const hot = [0, 0, 0, 0];
  let [bed, outside, changes, top, first, tower] = [0, 0, 0, 0, 0, false];
  // Square millimetres of the bed: over which of them the tower is printed, and over which of them anything else.
  const SIZE = 272;
  const [TOWER, OTHER] = [1, 2];
  const ground = new Uint8Array(SIZE * SIZE);
  const mark = (x0, y0, x1, y1, what) => {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0)) || 1;
    for (let i = 0; i <= steps; i++) ground[Math.floor(y0 + ((y1 - y0) * i) / steps) * SIZE + Math.floor(x0 + ((x1 - x0) * i) / steps)] |= what;
  };
  const layers = follow(bytes, {
    line(x0, y0, x1, y1, z, head, part) {
      if (part !== 'Custom') mark(x0, y0, x1, y1, part === 'Prime tower' ? TOWER : OTHER);
      if (Math.min(x0, x1) < BED.left || Math.max(x0, x1) > BED.right || Math.min(y0, y1) < BED.front || Math.max(y0, y1) > BED.back) outside += 1;
      printed[head] = (printed[head] ?? 0) + 1;
      first ||= z;
      if (z > top) top = z;
      if (part === 'Prime tower') tower = true;
      if (!PARTS[part]) return;
      box.left = Math.min(box.left, x0, x1);
      box.right = Math.max(box.right, x0, x1);
      box.front = Math.min(box.front, y0, y1);
      box.back = Math.max(box.back, y0, y1);
      box.top = Math.max(box.top, z);
    },
    change: () => (changes += 1),
    heat(what, head, much) {
      if (what === 'bed') bed = Math.max(bed, much);
      else hot[head] = Math.max(hot[head] ?? 0, much);
    },
  });
  // The settings that it was made with stand at its end.
  const end = latin.decode(bytes.slice(-200_000));
  const setting = (key) => new RegExp(`^; ${key} = (.*)$`, 'm').exec(end)?.[1];
  const used = printed.flatMap((n, head) => (n ? [head] : []));
  const wrong = (is, what) => is && problems.push(what);
  wrong(setting('printer_model') !== 'Snapmaker U1', `made for ${setting('printer_model')}`);
  wrong(setting('gcode_flavor') !== 'klipper', `written for ${setting('gcode_flavor')}`);
  wrong(!layers || !used.length, 'nothing is printed');
  wrong(outside, `${outside} lines outside the plate`);
  wrong(top > BED.top + 0.05, `${top} mm high`);
  wrong(first < 0.1 || first > 0.4, `begins ${first} mm above the plate`);
  wrong(used.some((head) => head >= heads.length), `prints with head ${used.map((h) => h + 1).join(', ')}`);
  wrong(used.some((head) => !(hot[head] >= 180 && hot[head] <= 300)), `heads at ${hot.join(', ')} degrees`);
  wrong(bed < 35 || bed > 110, `plate at ${bed} degrees`);
  wrong(used.length > 1 && !tower, 'no tower to clean the heads on');
  wrong(ground.includes(TOWER | OTHER), `the tower stands in the way at ${ground.reduce((n, is) => n + (is === (TOWER | OTHER)), 0)} mm²`);
  wrong(!/^PRINT_END\b/m.test(end), 'does not end the way the U1 needs it');
  return { problems, layers, used, changes, box, bed, hot };
};

// --- The picture ---

/** A sheet to draw on, seen from the front of the printer, a little from the right and from above. What is nearer covers what is behind it. */
function canvas(box, wide, high) {
  const [turn, tilt] = [(30 * Math.PI) / 180, (34 * Math.PI) / 180];
  const [right, up, near] = [
    [Math.cos(turn), Math.sin(turn), 0],
    [-Math.sin(tilt) * Math.sin(turn), Math.sin(tilt) * Math.cos(turn), Math.cos(tilt)],
    [Math.cos(tilt) * Math.sin(turn), -Math.cos(tilt) * Math.cos(turn), Math.sin(tilt)],
  ];
  const along = (axis, x, y, z) => axis[0] * x + axis[1] * y + axis[2] * z;
  const span = (axis) => {
    const all = [box.left, box.right].flatMap((x) => [box.front, box.back].flatMap((y) => [0, box.top].map((z) => along(axis, x, y, z))));
    return [Math.min(...all), Math.max(...all)];
  };
  const [[x0, x1], [y0, y1]] = [span(right), span(up)];
  const scale = Math.min((wide * 0.88) / (x1 - x0 || 1), (high * 0.84) / (y1 - y0 || 1));
  const [midX, midY] = [wide / 2 - ((x0 + x1) / 2) * scale, high / 2 + ((y0 + y1) / 2) * scale];
  return { right, up, near, along, scale, midX, midY, wide, high, depth: new Float32Array(wide * high).fill(-1e9), which: new Uint8Array(wide * high) };
}

/** The model as it is in the file, before anything of it is sliced: triangles, each in the colour of its head. From one of the `heights` on, everything has the colour of another head. */
self.drawMesh = ({ positions, filaments }, colours, wide, high, heights = []) => {
  const box = { left: Infinity, front: Infinity, right: -Infinity, back: -Infinity, top: 0 };
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    if (x < box.left) box.left = x;
    if (x > box.right) box.right = x;
    if (y < box.front) box.front = y;
    if (y > box.back) box.back = y;
    if (z > box.top) box.top = z;
  }
  const on = canvas(box, wide, high);
  const { right, up, near, scale, midX, midY, depth, which } = on;
  const at = (z, own) => heights.findLast((h) => z > h.z - 0.05)?.head ?? own;
  // There can be millions of triangles, so nothing is made for each: only numbers.
  const [rx, ry] = right;
  const [ux, uy, uz] = up;
  const [nx, ny, nz] = near;
  const px = new Float64Array(3);
  const py = new Float64Array(3);
  const pd = new Float64Array(3);
  for (let t = 0; t < filaments.length; t++) {
    for (let k = 0, i = t * 9; k < 3; k++, i += 3) {
      const x = positions[i];
      const y = positions[i + 1];
      const z = positions[i + 2];
      px[k] = midX + (rx * x + ry * y) * scale;
      py[k] = midY - (ux * x + uy * y + uz * z) * scale;
      pd[k] = nx * x + ny * y + nz * z;
    }
    const ax = px[1] - px[0];
    const ay = py[1] - py[0];
    const bx = px[2] - px[0];
    const by = py[2] - py[0];
    const area = ax * by - ay * bx;
    if (Math.abs(area) < 1e-6) continue;
    const low = Math.max(0, Math.ceil(Math.min(py[0], py[1], py[2]) - 0.5));
    const last = Math.min(high - 1, Math.floor(Math.max(py[0], py[1], py[2]) - 0.5));
    const from = Math.max(0, Math.ceil(Math.min(px[0], px[1], px[2]) - 0.5));
    const to = Math.min(wide - 1, Math.floor(Math.max(px[0], px[1], px[2]) - 0.5));
    const colour = filaments[t] || 1;
    const z0 = positions[t * 9 + 2];
    for (let row = low; row <= last; row++) {
      const dy = row + 0.5 - py[0];
      for (let col = from; col <= to; col++) {
        const dx = col + 0.5 - px[0];
        const a = (dx * by - dy * bx) / area;
        const b = (ax * dy - ay * dx) / area;
        if (a < -1e-3 || b < -1e-3 || a + b > 1.001) continue;
        const d = pd[0] + a * (pd[1] - pd[0]) + b * (pd[2] - pd[0]);
        const i = row * wide + col;
        if (d <= depth[i]) continue;
        depth[i] = d;
        which[i] = heights.length ? at(z0 + a * (positions[t * 9 + 5] - z0) + b * (positions[t * 9 + 8] - z0), colour) : colour;
      }
    }
  }
  return light(on, colours, 1);
};

/** The model as it will come out. Every printed line is drawn with its real width and height. */
self.drawGcode = (bytes, box, colours, wide, high) => {
  const on = canvas(box, wide, high);
  const { right, up, near, along, scale, midX, midY, depth, which } = on;

  /** A flat piece with two pairs of parallel edges: a corner, and the two edges that leave it, on the picture and in depth. */
  const piece = (ox, oy, od, ax, ay, ad, bx, by, bd, colour) => {
    const area = ax * by - ay * bx;
    if (Math.abs(area) < 1e-3) return;
    // A little larger than it is, so that no gap shows between two of them.
    const ea = 0.35 / Math.hypot(ax, ay);
    const eb = 0.35 / Math.hypot(bx, by);
    const low = Math.max(0, Math.ceil(oy + Math.min(0, ay) + Math.min(0, by) - 0.85));
    const last = Math.min(high - 1, Math.floor(oy + Math.max(0, ay) + Math.max(0, by) - 0.15));
    const [ax1, bx1] = [by / area, -ay / area]; // how much further along both edges one step to the right is
    const [ax0, bx0] = [ax1 * (0.5 - ox), bx1 * (0.5 - ox)];
    for (let row = low; row <= last; row++) {
      const dy = row + 0.5 - oy;
      const a = ax0 - (bx / area) * dy;
      const b = bx0 + (ax / area) * dy;
      let [from, to] = [0, wide - 1];
      if (Math.abs(ax1) > 1e-9) {
        const [p, q] = [(-ea - a) / ax1, (1 + ea - a) / ax1];
        from = Math.max(from, Math.min(p, q));
        to = Math.min(to, Math.max(p, q));
      } else if (a < -ea || a > 1 + ea) continue;
      if (Math.abs(bx1) > 1e-9) {
        const [p, q] = [(-eb - b) / bx1, (1 + eb - b) / bx1];
        from = Math.max(from, Math.min(p, q));
        to = Math.min(to, Math.max(p, q));
      } else if (b < -eb || b > 1 + eb) continue;
      const step = ax1 * ad + bx1 * bd;
      const start = Math.ceil(from);
      let d = od + a * ad + b * bd + start * step;
      for (let i = row * wide + start, stop = row * wide + Math.floor(to); i <= stop; i++, d += step) {
        if (d > depth[i]) {
          depth[i] = d;
          which[i] = colour;
        }
      }
    }
  };

  /** One printed line: its upper side, and the side that faces the camera. */
  const draw = (ax, ay, bx, by, z, width, height, colour) => {
    const length = Math.hypot(bx - ax, by - ay);
    const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
    // Its ends are round. This much longer it looks the same, and corners close.
    const more = width * 0.3;
    const [sx, sy] = [ax - ux * more, ay - uy * more];
    const [lx, ly] = [ux * (length + 2 * more), uy * (length + 2 * more)];
    let [nx, ny] = [-uy, ux];
    if (nx * near[0] + ny * near[1] < 0) [nx, ny] = [-nx, -ny];
    // The corner of its upper side that is nearest to the camera's side.
    const [cx, cy] = [sx + (nx * width) / 2, sy + (ny * width) / 2];
    const ox = midX + along(right, cx, cy, z) * scale;
    const oy = midY - along(up, cx, cy, z) * scale;
    const od = along(near, cx, cy, z);
    const [px, py, pd] = [along(right, lx, ly, 0) * scale, -along(up, lx, ly, 0) * scale, along(near, lx, ly, 0)];
    piece(ox, oy, od, px, py, pd, -along(right, nx, ny, 0) * width * scale, along(up, nx, ny, 0) * width * scale, -along(near, nx, ny, 0) * width, colour);
    piece(ox, oy, od, px, py, pd, 0, up[2] * height * scale, -near[2] * height, colour);
  };

  // Steps too short to be seen are joined.
  const short = (1.2 / scale) ** 2;
  let open = false;
  let [ax, ay, bx, by, bz, w, h, colour] = [0, 0, 0, 0, 0, 0, 0, 0];
  const close = () => {
    if (open && (ax !== bx || ay !== by)) draw(ax, ay, bx, by, bz, w, h, colour);
    open = false;
  };
  follow(bytes, {
    line(x0, y0, x1, y1, z, head, part, width, height) {
      if (PARTS[part] !== 'seen') return;
      if (!open) [open, ax, ay] = [true, x0, y0];
      [bx, by, bz, w, h, colour] = [x1, y1, z, width, height, head + 1];
      if ((bx - ax) ** 2 + (by - ay) ** 2 >= short) {
        draw(ax, ay, bx, by, bz, w, h, colour);
        [ax, ay] = [bx, by];
      }
    },
    jump: close,
  });
  close();
  return light(on, colours, Math.min(7, Math.max(2, Math.round(0.26 * scale))));
};

/** Light on the shape. Which way a surface looks is read from the depths around it, as `far` as more than one layer reaches, so that a slope is one slope. */
function light({ depth, which, wide, high, scale }, colours, far) {
  const soft = (from, step) => {
    const to = new Float32Array(from.length);
    for (let y = 0, i = 0; y < high; y++) {
      for (let x = 0; x < wide; x++, i++) {
        if (!which[i]) continue;
        const here = from[i];
        const place = step === 1 ? x : y;
        const [low, top] = [Math.max(-far, -place), Math.min(far, (step === 1 ? wide : high) - 1 - place)];
        let [sum, n] = [0, 0];
        for (let k = low; k <= top; k++) {
          const j = i + k * step;
          // Not across an edge, where something else lies behind.
          if (!which[j] || Math.abs(from[j] - here) > 0.4 + (Math.abs(k) * 4) / scale) continue;
          sum += from[j];
          n += 1;
        }
        to[i] = sum / n;
      }
    }
    return to;
  };
  const smooth = soft(soft(depth, 1), wide);
  const slope = (i, step) => {
    const [a, b] = [i - step, i + step];
    const limit = 6 / scale;
    const back = which[a] && Math.abs(smooth[i] - smooth[a]) < limit;
    const on = which[b] && Math.abs(smooth[b] - smooth[i]) < limit;
    if (back && on) return ((smooth[b] - smooth[a]) / 2) * scale;
    return back ? (smooth[i] - smooth[a]) * scale : on ? (smooth[b] - smooth[i]) * scale : 0;
  };
  // Black gets some light of its own, or it would have no shape.
  const paint = colours.map((hex) => {
    const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
    const dark = Math.max(0, 72 - Math.max(...rgb)) * 0.9;
    return rgb.map((v) => v * 0.94 + dark + 8);
  });
  const picture = new Uint8ClampedArray(wide * high * 4);
  for (let y = 1, i = wide; y < high - 1; y++) {
    i = y * wide;
    for (let x = 0; x < wide; x++, i++) {
      if (!which[i]) continue;
      const [gx, gy] = [-slope(i, 1), slope(i, wide)];
      const size = Math.sqrt(gx * gx + gy * gy + 1);
      // From the upper left, over the shoulder.
      const lit = Math.max(0, (gx * -0.42 + gy * 0.62 + 0.66) / size);
      const shine = Math.max(0, (gx * -0.23 + gy * 0.34 + 0.91) / size) ** 48 * 26;
      const colour = paint[which[i] - 1];
      const bright = 0.4 + 0.66 * lit;
      picture[i * 4] = colour[0] * bright + shine;
      picture[i * 4 + 1] = colour[1] * bright + shine;
      picture[i * 4 + 2] = colour[2] * bright + shine;
      picture[i * 4 + 3] = 255;
    }
  }
  return picture;
}

// --- Pictures as files ---

const CHECK = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** Pixels with four bytes each as a PNG. */
self.png = async (pixels, wide, high) => {
  const row = wide * 4 + 1;
  const rows = new Uint8Array(row * high);
  for (let y = 0; y < high; y++) rows.set(pixels.subarray(y * wide * 4, (y + 1) * wide * 4), y * row + 1);
  const packed = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const part = (name, data) => {
    const all = new Uint8Array(data.length + 12);
    const view = new DataView(all.buffer);
    view.setUint32(0, data.length);
    all.set(letters(name), 4);
    all.set(data, 8);
    let sum = -1;
    for (let i = 4; i < data.length + 8; i++) sum = CHECK[(sum ^ all[i]) & 255] ^ (sum >>> 8);
    view.setUint32(data.length + 8, ~sum);
    return all;
  };
  const size = new Uint8Array(13);
  new DataView(size.buffer).setUint32(0, wide);
  new DataView(size.buffer).setUint32(4, high);
  size.set([8, 6], 8); // eight bits for each of red, green, blue and how solid it is
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', size), part('IDAT', packed), part('IEND', new Uint8Array())], { type: 'image/png' });
};

/** A square picture made smaller. */
function smaller(pixels, from, to) {
  const out = new Uint8ClampedArray(to * to * 4);
  for (let y = 0; y < to; y++) {
    for (let x = 0; x < to; x++) {
      let [r, g, b, a, n] = [0, 0, 0, 0, 0];
      for (let v = Math.floor((y * from) / to); v < ((y + 1) * from) / to; v++) {
        for (let u = Math.floor((x * from) / to); u < ((x + 1) * from) / to; u++, n++) {
          const i = (v * from + u) * 4;
          if (!pixels[i + 3]) continue;
          ((r += pixels[i]), (g += pixels[i + 1]), (b += pixels[i + 2]), (a += 1));
        }
      }
      if (a) out.set([r / a, g / a, b / a, (a / n) * 255], (y * to + x) * 4);
    }
  }
  return out;
}

/** The pictures that a file for the U1 carries at its head, written the way the slicer itself does. The printer's screen and the list of files show them. */
self.pictures = async (pixels, size) => {
  let text = '';
  for (const to of [48, 300]) {
    const bytes = new Uint8Array(await (await png(smaller(pixels, size, to), to, to)).arrayBuffer());
    let raw = '';
    for (const b of bytes) raw += String.fromCharCode(b);
    const base = btoa(raw);
    text += `; THUMBNAIL_BLOCK_START\n\n;\n; thumbnail begin ${to}x${to} ${base.length}\n${base.replace(/.{1,78}/g, '; $&\n')}; thumbnail end\n; THUMBNAIL_BLOCK_END\n\n`;
  }
  return text;
};

/** Where the pictures belong: right behind the head of the file. */
self.afterHeader = (bytes) => {
  const start = latin.decode(bytes.slice(0, 20_000));
  const found = /; HEADER_BLOCK_END\n\n/.exec(start);
  return found ? found.index + found[0].length : 0;
};
