// Builds the resting place of every dot in every scene.
// One dot is eight floats: x, y, z, kind, then four numbers the shader reads
// according to the kind (see shaders.js). Kind 0 stands still, 9 is unused.

export const STRIDE = 8;
const FLOOR = -.62;

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Builder {
  constructor(count, seed) {
    this.count = count;
    this.data = new Float32Array(count * STRIDE);
    this.keys = new Float32Array(count);   // sort order: roughly, how far left the dot sits
    this.n = 0;
    this.rand = seeded(seed);
    // surfaces keep their look when a phone gets fewer dots: the lattice widens
    this.step = Math.sqrt(36000 / count);
  }
  get left() { return this.count - this.n; }
  add(x, y, z, kind, a, b, c, d, key = x) {
    if (this.n >= this.count) return;
    const o = this.n * STRIDE, data = this.data;
    data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = kind;
    data[o + 4] = a; data[o + 5] = b; data[o + 6] = c; data[o + 7] = d;
    this.keys[this.n++] = key;
  }

  /** The six faces of a box, as a lattice. */
  box(cx, cy, cz, hx, hy, hz, step, kind, q) {
    const nx = Math.max(1, Math.round(2 * hx / step)), ny = Math.max(1, Math.round(2 * hy / step)), nz = Math.max(1, Math.round(2 * hz / step));
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) {
      const edges = (i === 0 || i === nx) + (j === 0 || j === ny) + (k === 0 || k === nz);
      if (!edges) continue;
      const v = q(edges);
      this.add(cx - hx + 2 * hx * i / nx, cy - hy + 2 * hy * j / ny, cz - hz + 2 * hz * k / nz, kind, v[0], v[1], v[2], v[3]);
    }
  }

  /** Requests: trains of dots that share a lane and a phase. */
  trains(trains, length, make) {
    for (let t = 0; t < trains; t++) {
      const lane = make(t, this.rand), key = (this.rand() - .5) * 3.2;
      for (let i = 0; i < length; i++) this.add(...lane(i / (length - 1)), key);
    }
  }

  /** A floor that fades out, so objects have something to stand on. */
  floor(y, radius, step, lum, heat = .12, maxDots = Infinity) {
    step *= this.step;
    const stop = Math.min(this.count, this.n + maxDots);
    const m = Math.ceil(radius / step);
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
      if (this.n >= stop) return;
      const x = i * step, z = j * step, d = Math.hypot(x, z * 1.25) / radius;
      if (d < 1) this.add(x, y, z, 0, heat, lum * (1 - d) ** 1.4, .011, 0);
    }
  }

  /** Park what is left, then line the dots up left to right so scenes flow into each other. */
  finish(jitter = .5) {
    while (this.n < this.count) this.add((this.rand() - .5) * 3, (this.rand() - .5) * 2, 0, 9, 0, 0, 0, 0);
    return ordered(this.data, this.keys, this.count, this.rand, jitter);
  }
}

function ordered(data, keys, count, rand, jitter) {
  const B = 1024, bucket = new Uint16Array(count), start = new Uint32Array(B + 1);
  for (let i = 0; i < count; i++) {
    const x = keys[i] + (rand() - .5) * jitter;
    bucket[i] = Math.max(0, Math.min(B - 1, ((x + 2.2) / 4.4 * B) | 0));
    start[bucket[i] + 1]++;
  }
  for (let b = 0; b < B; b++) start[b + 1] += start[b];
  const out = new Float32Array(count * STRIDE);
  for (let i = 0; i < count; i++) out.set(data.subarray(i * STRIDE, i * STRIDE + STRIDE), start[bucket[i]]++ * STRIDE);
  return out;
}

// 0. Dots drifting across an empty screen, before there is a picture.
export function rain(count) {
  const b = new Builder(count, 11);
  while (b.left) {
    const near = b.rand();
    b.add((b.rand() - .5) * 7.2, (b.rand() - .5) * 3.4, (near - .5) * 2.4, 2, .15 + near * .5, .10 + near * .5, .008 + near * .012, 0);
  }
  return b.finish();
}

// 1. The portrait: one dot per halftone cell that is not background. The cells
// sit on a grid turned 45 degrees, which the photograph's shader shares.
export function portrait(count, photo) {
  const width = photo.naturalWidth, height = photo.naturalHeight;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const want = Math.min(count, 27000);
  let pitch = Math.sqrt(width * height * .55 * 2 / want), cells, cols, rows;
  for (let tries = 0; tries < 6; tries++) {
    cols = width / pitch; rows = height / pitch;       // two cells per grid square
    const w = canvas.width = Math.round(cols * 2), h = canvas.height = Math.round(rows * 2);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    cells = [];
    for (let a = 0; a < cols + rows; a++) for (let b = -Math.ceil(rows); b < cols; b++) {
      const u = (a + b + 1) / 2 / cols, v = (a - b) / 2 / rows;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      const i = ((v * h | 0) * w + (u * w | 0)) * 4;
      if (Math.max(px[i], px[i + 1], px[i + 2]) > 9) cells.push([u, v, px[i], px[i + 1], px[i + 2]]);
    }
    if (cells.length <= count) break;
    pitch *= Math.sqrt(cells.length / count) * 1.004;
  }
  const halfY = 1.45, halfX = halfY * width / height, size = 2 * halfY / rows * .72 * Math.SQRT1_2;
  const b = new Builder(count, 23), extra = new Float32Array(count * 6);
  const order = cells.map((c, i) => [c[0] + (b.rand() - .5) * .16, i]).sort((p, q) => p[0] - q[0]);
  // spread the dots over the whole list, so left to right still lines up with other scenes
  for (let i = 0; i < count; i++) b.data[i * STRIDE + 3] = 9;
  order.forEach(([, c], i) => {
    const [u, v, red, green, blue] = cells[c], at = Math.floor(i * count / cells.length);
    b.data.set([(u * 2 - 1) * halfX, (1 - v * 2) * halfY, 0, 0, .3, 1, size, 0], at * STRIDE);
    extra.set([red / 255, green / 255, blue / 255, 1.2, u, v], at * 6);
  });
  return { data: b.data, extra, cells: [cols, rows], half: [halfX, halfY], dots: cells.length };
}

// 2. Apps, Go services, a cache and a database.
export function cache(count) {
  const b = new Builder(count, 31), s = b.step;
  const face = (heat, lum, size) => edges => [heat, edges > 1 ? lum * 2.1 : lum, size, 0];
  // the two kinds of app: phone and desktop, seen from the side they face
  const panel = (z0, w, y0, h) => {
    const step = .024 * s, nz = Math.round(w / step), ny = Math.round(h / step);
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= ny; j++) {
      const rim = i === 0 || j === 0 || i === nz || j === ny;
      b.add(-1.46, y0 + h * j / ny, z0 - w / 2 + w * i / nz, 0, .22, rim ? .95 : .20, rim ? .017 : .012, 0);
    }
  };
  panel(.36, .24, -.56, .46);
  panel(-.26, .62, -.50, .42);
  for (const z of [-.54, -.18, .18, .54]) b.box(-.54, -.25, z, .095, .095, .095, .0215 * s, 0, face(.14, .42, .0140));
  // the cache: a thin wall
  { const step = .030 * s, n = Math.round(1.24 / step), m = Math.round(.78 / step);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const rim = i === 0 || j === 0 || i === n || j === m;
      b.add(.20, -.60 + .80 * j / m, -.62 + 1.24 * i / n, 3, 0, rim ? 1.5 : .55, rim ? .020 : .0150, 0);
    } }
  // the database: a cylinder whose lit height is its load
  { const r = .36, h = 1.02, step = .030 * s, around = Math.round(2 * Math.PI * r / step), up = Math.round(h / step);
    for (let j = 0; j <= up; j++) for (let i = 0; i < around; i++) {
      const a = 2 * Math.PI * (i + (j % 2) * .5) / around, v = j / up, band = Math.abs((v * 3) % 1) < .06;
      b.add(1.10 + Math.cos(a) * r, FLOOR + .02 + h * v, Math.sin(a) * r, 4, 0, band ? .85 : .42, .0165, v);
    }
    for (let q = 1; q * step < r; q++) { const n = Math.round(2 * Math.PI * q * step / step);
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; b.add(1.10 + Math.cos(a) * q * step, FLOOR + .02 + h, Math.sin(a) * q * step, 4, 0, .34, .0145, 1); } } }
  const tail = 26, zs = [-.54, -.18, .18, .54];
  b.trains(Math.min(250, Math.floor(count * .20 / tail)), tail, (t, rand) => {
    const phone = rand() < .4, y = phone ? -.52 + rand() * .38 : -.46 + rand() * .34;
    const z = phone ? .36 + (rand() - .5) * .18 : -.26 + (rand() - .5) * .54;
    const lane = rand(), phase = rand(), seed = rand(), service = zs[t % 4];
    return i => [y, z, lane, 2, service, phase, i, seed];
  });
  b.floor(FLOOR, 2.1, .040, .62);
  return b.finish(.7);
}

// 3. A made-up town: streets, outlets as pins, and one sales route.
export function map(count) {
  const b = new Builder(count, 47), rand = b.rand;
  const W = 3.3, D = 2.2, cols = 17, rows = 12, y0 = -.16;
  const nodes = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const jx = (rand() - .5) * .09, jz = (rand() - .5) * .08;
    const bend = Math.sin(j * .5) * .07, sway = Math.sin(i * .42 + 1) * .09;
    nodes.push([(i / (cols - 1) - .5) * W + jx + bend, (j / (rows - 1) - .5) * D + jz + sway]);
  }
  const at = (i, j) => j * cols + i;
  const tiles = 9 * 6, shuffle = [...Array(tiles).keys()];
  for (let i = tiles - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [shuffle[i], shuffle[j]] = [shuffle[j], shuffle[i]]; }
  const orderAt = (x, z) => {
    const tx = Math.max(0, Math.min(8, ((x / W + .5) * 9) | 0)), tz = Math.max(0, Math.min(5, ((z / D + .5) * 6) | 0));
    return .02 + .94 * (shuffle[tz * 9 + tx] / tiles * .7 + (tx + tz) / 13 * .3);
  };
  const fade = (x, z) => { const d = Math.max(Math.abs(x) / (W / 2), Math.abs(z) / (D / 2)); return d > .97 ? .35 : 1; };
  const line = (p, q, step, y, kind, lum, size, extra) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const u = i / n, x = p[0] + (q[0] - p[0]) * u, z = p[1] + (q[1] - p[1]) * u;
      b.add(x, y, z, kind, orderAt(x, z), lum * fade(x, z), size, extra ? extra(u) : 0);
    }
  };
  const near = Array.from(nodes, () => []);
  const link = (p, q, main) => { near[p].push(q); near[q].push(p); line(nodes[p], nodes[q], (main ? .0135 : .021) * b.step, y0, 0 + 5, main ? .80 : .36, main ? .0165 : .0125); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (i < cols - 1 && (j % 4 === 1 || rand() < .86)) link(at(i, j), at(i + 1, j), j % 4 === 1);
    if (j < rows - 1 && (i % 5 === 2 || rand() < .84)) link(at(i, j), at(i, j + 1), i % 5 === 2);
  }
  // the route visits stops in turn, always along streets
  const stops = [at(1, 9), at(4, 6), at(3, 2), at(8, 1), at(10, 5), at(7, 8), at(11, 10), at(14, 7), at(15, 2)];
  const path = [];
  for (let s = 0; s < stops.length - 1; s++) {
    const from = stops[s], to = stops[s + 1], prev = new Map([[from, -1]]), queue = [from];
    while (queue.length) { const n = queue.shift(); if (n === to) break; for (const m of near[n]) if (!prev.has(m)) { prev.set(m, n); queue.push(m); } }
    const leg = []; for (let n = to; n !== -1 && n !== undefined; n = prev.get(n)) leg.unshift(n);
    path.push(...(s ? leg.slice(1) : leg));
  }
  for (let i = 0; i < path.length - 1; i++)
    line(nodes[path[i]], nodes[path[i + 1]], .0105 * b.step, y0 + .012, 4, .95, .021, u => (i + u) / (path.length - 1));
  // outlets
  const pins = new Set(stops);
  while (pins.size < 52) pins.add((rand() * nodes.length) | 0);
  for (const n of pins) {
    const [x, z] = nodes[n], on = stops.includes(n), h = on ? .27 : .13 + rand() * .07, order = orderAt(x, z);
    for (let i = 0; i < 9; i++) b.add(x, y0 + h * i / 9, z, 3, order, on ? .75 : .40, .012, 0);
    const heads = Math.round((on ? 64 : 26) / b.step ** 2), r = on ? .036 : .021;
    for (let i = 0; i < heads; i++) {
      const v = 1 - 2 * (i + .5) / heads, a = i * 2.39996, c = Math.sqrt(1 - v * v);
      b.add(x + Math.cos(a) * c * r, y0 + h + r * v, z + Math.sin(a) * c * r, 3, order, on ? 1.5 : .85, .0145, 0);
    }
  }
  // buildings: loose texture inside the blocks
  const fill = Math.max(0, Math.min(b.left, Math.round(count * .42)));
  for (let i = 0; i < fill; i++) {
    const x = (rand() - .5) * W, z = (rand() - .5) * D;
    b.add(x, y0 - .004, z, 5, orderAt(x, z), (.06 + .20 * rand() ** 3) * fade(x, z), .0115, 0);
  }
  return b.finish(.4);
}

// 4. A solid block made of 27 modules.
export function split(count) {
  const b = new Builder(count, 59), h = .172;
  for (let id = 0; id < 27; id++)
    b.box(0, 0, 0, h, h, h, .0405 * b.step, 2, edges => [id, edges > 1 ? .72 : .27, .0165, 0]);
  const tail = 18, dirs = [1, 3, 9];
  b.trains(Math.min(360, Math.floor(count * .19 / tail)), tail, (t, rand) => {
    let from, to;
    do {
      from = (rand() * 27) | 0; const d = dirs[(rand() * 3) | 0], sign = rand() < .5 ? -1 : 1; to = from + d * sign;
      if (to < 0 || to > 26) to = -1;
      else if (d === 1 && ((from / 3) | 0) !== ((to / 3) | 0)) to = -1;
      else if (d === 3 && ((from / 9) | 0) !== ((to / 9) | 0)) to = -1;
    } while (to < 0);
    const y = (rand() - .5) * .10, z = (rand() - .5) * .10, phase = rand(), seed = rand();
    return i => [y, z, phase, 3, from, to, i, seed];
  });
  for (let i = 0; i < b.n; i++) {          // modules are built at the origin: sort them by where they stand
    if (b.data[i * STRIDE + 3] === 2) b.keys[i] = (b.data[i * STRIDE + 4] % 3 - 1) * .8;
  }
  b.floor(-1.02, 2.1, .045, .50);
  return b.finish(.9);
}

// 5. A log with three partitions, four channels, and a store for delivery logs.
const ICONS = [
  c => { c.strokeRect(14, 28, 92, 64); c.beginPath(); c.moveTo(14, 30); c.lineTo(60, 66); c.lineTo(106, 30); c.stroke(); },                       // email
  c => { c.beginPath(); c.moveTo(28, 20); c.arcTo(106, 20, 106, 82, 14); c.arcTo(106, 82, 14, 82, 14); c.arcTo(14, 82, 14, 20, 14); c.arcTo(14, 20, 106, 20, 14); c.stroke(); c.beginPath(); c.moveTo(34, 82); c.lineTo(34, 104); c.lineTo(58, 82); c.stroke();
         for (const x of [38, 60, 82]) { c.beginPath(); c.arc(x, 51, 6, 0, 7); c.fill(); } },                                                      // SMS
  c => { c.beginPath(); c.moveTo(24, 84); c.quadraticCurveTo(36, 74, 36, 52); c.arc(60, 48, 24, Math.PI, 0); c.quadraticCurveTo(84, 74, 96, 84); c.closePath(); c.stroke();
         c.beginPath(); c.arc(60, 92, 10, 0, Math.PI); c.fill(); c.beginPath(); c.moveTo(60, 24); c.lineTo(60, 12); c.stroke(); },                  // push
  c => { c.strokeRect(14, 20, 92, 80); c.beginPath(); c.moveTo(14, 42); c.lineTo(106, 42); c.stroke(); c.fillRect(28, 56, 28, 30); c.fillRect(66, 56, 26, 8); c.fillRect(66, 74, 26, 8); }, // in-app
];
export function fanout(count) {
  const b = new Builder(count, 67), s = b.step, L = 1.2, cell = .1;
  for (let row = -1; row <= 1; row++) for (let c = 0; c < L / cell; c++) {
    const key = c * cell - 1;
    b.box(0, row * .165, 0, .039, .062, .062, .0205 * s, 2, edges => [c * cell, edges > 1 ? .95 : .22, edges > 1 ? .0145 : .012, 0]);
    for (let i = b.n - 1; i >= 0 && b.keys[i] > -.05 && b.keys[i] < .05 && b.data[i * STRIDE + 4] === Math.fround(c * cell); i--) b.keys[i] = key;
  }
  b.trains(54, 24, (t, rand) => {
    const phase = rand(), row = ((t % 3) - 1) * .165, y = (rand() - .5) * .07, z = (rand() - .5) * .08;
    return i => [y, row, z, 3, phase, i, 0, 0];
  });
  b.trains(Math.floor(132 / s), 30, (t, rand) => {
    const phase = rand(), a = rand() * Math.PI * 2, r = .012 + .030 * Math.sqrt(rand());
    return i => [0, Math.sin(a) * r, Math.cos(a) * r, 4, phase, i, t % 4, ((t >> 2) % 3 - 1) * .165];
  });
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true }), size = 120;
  canvas.width = canvas.height = size;
  ICONS.forEach((draw, channel) => {
    ctx.clearRect(0, 0, size, size); ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ctx.fillStyle = '#fff';
    draw(ctx);
    const px = ctx.getImageData(0, 0, size, size).data, alpha = Uint8Array.from({ length: size * size }, (_, i) => px[i * 4 + 3]);
    const { points, pitch } = sampleMask(alpha, size, size, Math.round(520 / s ** 2)), w = .37;
    for (const [x, y] of points) b.add(1.36 + (x - .5) * w, (1.5 - channel) * .46 + (.5 - y) * w, 0, 5, channel, .95, Math.min(.019, pitch * w * .8), 0);
  });
  b.trains(16, 20, (t, rand) => {
    const phase = rand(), x = (rand() - .5) * .16, z = (rand() - .5) * .10;
    return i => [x, 0, z, 6, phase, i, 0, 0];
  });
  { const r = .17, h = .22, step = .024 * s, around = Math.round(2 * Math.PI * r / step), up = Math.round(h / step);
    for (let j = 0; j <= up; j++) for (let i = 0; i < around; i++) {
      const a = 2 * Math.PI * i / around; b.add(-.48 + Math.cos(a) * r, -.95 + h * j / up, Math.sin(a) * r, 0, .56, j === 0 || j === up ? .85 : .34, .0135, 0); } }
  b.floor(-.96, 2.0, .045, .42);
  return b.finish(.9);
}

// 6. One shop in the middle of everyone who could buy from it.
export function broadcast(count) {
  const b = new Builder(count, 79), s = b.step, golden = 2.399963;
  const crowd = Math.floor(count * .62), radius = 1.72;
  for (let i = 0; i < crowd; i++) {
    const r = radius * Math.sqrt((i + 60) / (crowd + 60)), a = i * golden;
    b.add(Math.cos(a) * r, -.18, Math.sin(a) * r, 2, r, .62 * (1 - smooth(1.45, 1.72, r) * .7), .0165 * Math.min(1.35, s), 0);
  }
  const shop = Math.round(620 / s ** 2);
  for (let i = 0; i < shop; i++) {
    const v = 1 - 2 * (i + .5) / shop, a = i * golden, c = Math.sqrt(1 - v * v), r = .115;
    b.add(Math.cos(a) * c * r, .10 + v * r, Math.sin(a) * c * r, 0, .02, 1.0, .0155, 0);
  }
  const tail = 22;
  b.trains(Math.min(520, Math.floor(b.left / tail)), tail, (t, rand) => {
    const r = .55 + Math.sqrt(rand()) * 1.12, a = rand() * Math.PI * 2, phase = rand(), active = rand(), speed = rand();
    return i => [Math.cos(a) * r, -.16, Math.sin(a) * r, 3, phase, i, active, speed];
  });
  return b.finish(.4);
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Lattice points where a drawing is lit, as close to `want` as the shape allows. */
function sampleMask(alpha, w, h, want) {
  let area = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i] > 127) area++;
  const pitch = Math.max(.8, Math.sqrt(area / want)), points = [];
  let odd = false;
  for (let y = pitch / 2; y < h; y += pitch * .866, odd = !odd)
    for (let x = pitch * (odd ? .25 : .75); x < w; x += pitch)
      if (alpha[(y | 0) * w + (x | 0)] > 127) points.push([x / w, y / h]);
  return { points, pitch: pitch / w };
}

// 7. A word, set in the page's own typeface.
export function word(count, text) {
  const w = 1200, h = 640, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const family = '"Science Gothic", "Arial Black", sans-serif';
  let px = 640;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${px}px ${family}`;
  px = Math.min(px, px * (w - 40) / ctx.measureText(text).width);
  ctx.font = `800 ${px}px ${family}`;
  const m = ctx.measureText(text);
  ctx.fillText(text, w / 2, h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const px4 = ctx.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px4[i * 4 + 3];
  const b = new Builder(count, 97 + text.length * 7);
  const { points, pitch } = sampleMask(alpha, w, h, Math.min(count * .60, 9000));
  const width = 3.1, size = Math.min(.040, pitch * width * .80);
  for (const [x, y] of points) b.add((x - .5) * width, (.5 - y) * width * h / w, (b.rand() - .5) * .03, 0, 0, .80, size, 0);
  const halo = Math.min(b.left, Math.round(count * .08));
  for (let i = 0; i < halo; i++) {
    const p = points[(b.rand() * points.length) | 0] || [.5, .5];
    b.add((p[0] - .5) * width + (b.rand() - .5) * .5, (.5 - p[1]) * width * h / w + (b.rand() - .5) * .5, (b.rand() - .5) * .6, 1, 0, .30 * b.rand(), .013, 0);
  }
  return b.finish(.3);
}

// 8. Indonesia, from a Natural Earth outline.
export function islands(count, image) {
  const w = image.naturalWidth, h = image.naturalHeight, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4];
  const b = new Builder(count, 113), width = 3.5;
  const { points, pitch } = sampleMask(alpha, w, h, Math.min(count * .145, 5200));
  const place = ([x, y]) => [(x - .5) * width, (.5 - y) * width * h / w];
  for (const p of points) { const [x, y] = place(p); b.add(x, y, 0, 2, 0, .85, Math.min(.026, pitch * width * .74), 0); }
  const tail = 44;
  b.trains(Math.min(66, Math.floor(b.left * .5 / tail)), tail, (t, rand) => {
    const [x, y] = place(points[(rand() * points.length) | 0]), a = rand() * Math.PI * 2, phase = rand();
    const ex = Math.cos(a) * (2.6 + rand()), ey = Math.sin(a) * (1.6 + rand() * .6);
    return i => [x, y, ex, 4, phase, i, ey, .5 + phase * .5];
  });
  { const step = .072 * b.step;                      // the sea
    for (let y = -.78; y < .8; y += step) for (let x = -1.95; x < 1.95; x += step) {
      const d = Math.hypot(x / 1.95, y / .8);
      if (d < 1) b.add(x, y, -.02, 0, .1, .20 * (1 - d) ** .8, .0095, 0);
    } }
  return b.finish(.3);
}
