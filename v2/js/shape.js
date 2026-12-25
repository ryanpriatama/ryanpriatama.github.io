// A small workshop: bent wire, turned parts, boxes and cut plates.
import { cross, norm, sub } from './vec.js';

const TAU = Math.PI * 2;

export class Shape {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.i = [];
    this.ink = [0, 0, 0, 255];
    this.m = null;
  }
  get count() {
    return this.p.length / 3;
  }

  paint(hex, gloss = 1) {
    const v = parseInt(hex.slice(1), 16);
    this.ink = [v >> 16, (v >> 8) & 255, v & 255, Math.round(gloss * 255)];
    return this;
  }
  // Put what follows at o, with its own x, y and z axes pointing along X, Y, Z.
  place(o = [0, 0, 0], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1]) {
    this.m = { o, X, Y, Z };
    return this;
  }

  v(x, y, z, a, b, c) {
    const m = this.m;
    if (m) {
      const { o, X, Y, Z } = m;
      [x, y, z] = [
        o[0] + X[0] * x + Y[0] * y + Z[0] * z,
        o[1] + X[1] * x + Y[1] * y + Z[1] * z,
        o[2] + X[2] * x + Y[2] * y + Z[2] * z,
      ];
      [a, b, c] = norm([
        X[0] * a + Y[0] * b + Z[0] * c,
        X[1] * a + Y[1] * b + Z[1] * c,
        X[2] * a + Y[2] * b + Z[2] * c,
      ]);
    }
    this.p.push(x, y, z);
    this.n.push(a, b, c);
    this.c.push(...this.ink);
    return this.p.length / 3 - 1;
  }
  grid(start, rows, cols) {
    for (let r = 0; r < rows - 1; r++)
      for (let k = 0; k < cols - 1; k++) {
        const a = start + r * cols + k,
          b = a + cols;
        this.i.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }

  // Wire along points; side and top are unit vectors across it (one of each per point).
  wire(P, side, top, r, seg = 7) {
    const s = this.count,
      n = P.length;
    for (let k = 0; k < n; k++)
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * TAU,
          c = Math.cos(t),
          d = Math.sin(t),
          A = side[k],
          B = top[k];
        const x = A[0] * c + B[0] * d,
          y = A[1] * c + B[1] * d,
          z = A[2] * c + B[2] * d;
        this.v(P[k][0] + x * r, P[k][1] + y * r, P[k][2] + z * r, x, y, z);
      }
    this.grid(s, n, seg + 1);
    for (const [k, w] of [
      [0, -1],
      [n - 1, 1],
    ])
      this.knob(P[k], r, side[k], top[k], w);
    return this;
  }
  knob(p, r, A, B, w) {
    // a rounded end
    const C = cross(A, B),
      s = this.count,
      seg = 7;
    for (let i = 0; i <= 2; i++)
      for (let j = 0; j <= seg; j++) {
        const f = ((i / 2) * Math.PI) / 2,
          t = (j / seg) * TAU,
          c = Math.cos(f) * Math.cos(t),
          d = Math.cos(f) * Math.sin(t),
          e = Math.sin(f) * w;
        const x = A[0] * c + B[0] * d + C[0] * e,
          y = A[1] * c + B[1] * d + C[1] * e,
          z = A[2] * c + B[2] * d + C[2] * e;
        this.v(p[0] + x * r, p[1] + y * r, p[2] + z * r, x, y, z);
      }
    this.grid(s, 3, seg + 1);
  }
  // Wire along any points at all.
  bend(P, r, seg = 7) {
    const side = [],
      top = [];
    let A = null;
    for (let k = 0; k < P.length; k++) {
      const T = norm(sub(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)]));
      if (!A) A = norm(cross(T, Math.abs(T[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
      else {
        const d = A[0] * T[0] + A[1] * T[1] + A[2] * T[2];
        A = norm([A[0] - T[0] * d, A[1] - T[1] * d, A[2] - T[2] * d]);
      }
      side.push(A);
      top.push(cross(T, A));
    }
    return this.wire(P, side, top, r, seg);
  }
  rod(a, b, r, seg = 7) {
    return this.bend([a, b], r, seg);
  }

  // Turned on a lathe round the local z axis: [radius, height] pairs; a repeated pair makes a crisp edge.
  turn(profile, seg = 40) {
    const n = profile.length,
      N = [];
    for (let k = 0; k < n; k++) {
      const same = (a, b) => a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-6;
      const prev = same(profile[k - 1], profile[k]) ? null : profile[k - 1],
        next = same(profile[k + 1], profile[k]) ? null : profile[k + 1];
      const a = prev || profile[k],
        b = next || profile[k];
      const d = [b[0] - a[0], b[1] - a[1]],
        l = Math.hypot(...d) || 1;
      N.push([d[1] / l, -d[0] / l]);
    }
    const s = this.count;
    for (let k = 0; k < n; k++)
      for (let j = 0; j <= seg; j++) {
        const t = (j / seg) * TAU,
          c = Math.cos(t),
          d = Math.sin(t),
          [r, h] = profile[k];
        this.v(r * c, r * d, h, N[k][0] * c, N[k][0] * d, N[k][1]);
      }
    this.grid(s, n, seg + 1);
    return this;
  }
  // A disc or drum with rounded rims, centred, its face towards local z.
  drum(r, h, b = 3, seg = 40) {
    const P = [
      [0, -h / 2],
      [r - b, -h / 2],
    ];
    for (let k = 0; k <= 4; k++) {
      const t = -Math.PI / 2 + ((k / 4) * Math.PI) / 2;
      P.push([r - b + Math.cos(t) * b, -h / 2 + b + Math.sin(t) * b]);
    }
    for (let k = 0; k <= 4; k++) {
      const t = ((k / 4) * Math.PI) / 2;
      P.push([r - b + Math.cos(t) * b, h / 2 - b + Math.sin(t) * b]);
    }
    P.push([r - b, h / 2], [0, h / 2]);
    return this.turn(P, seg);
  }
  ball(r, seg = 24, rows = 14) {
    const s = this.count;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= seg; j++) {
        const f = (i / rows) * Math.PI,
          t = (j / seg) * TAU,
          x = Math.sin(f) * Math.cos(t),
          y = Math.sin(f) * Math.sin(t),
          z = Math.cos(f);
        this.v(x * r, y * r, z * r, x, y, z);
      }
    this.grid(s, rows + 1, seg + 1);
    return this;
  }
  // A box with rounded edges, centred.
  box(w, h, d, r = 4, k = 3) {
    const H = [w / 2, h / 2, d / 2],
      ts = [];
    for (let i = 0; i <= k; i++) ts.push([-1, Math.tan((-Math.PI / 4) * (1 - i / k))]);
    for (let i = 0; i <= k; i++) ts.push([1, Math.tan(((Math.PI / 4) * i) / k)]);
    for (let f = 0; f < 3; f++)
      for (const w_ of [-1, 1]) {
        const s = this.count,
          u = (f + 1) % 3,
          v = (f + 2) % 3;
        for (const [su, a] of ts)
          for (const [sv, b] of ts) {
            const q = [0, 0, 0];
            q[f] = w_;
            q[u] = a;
            q[v] = b;
            const n = norm(q),
              g = [0, 0, 0];
            g[f] = w_;
            g[u] = su;
            g[v] = sv;
            this.v(...[0, 1, 2].map(m => g[m] * (H[m] - r) + n[m] * r), ...n);
          }
        this.grid(s, ts.length, ts.length);
      }
    return this;
  }
  // A plate cut from a sheet: any outline that the middle point can see all of.
  plate(outline, depth, b = 1.5) {
    const n = outline.length,
      N = [];
    let area = 0;
    for (let k = 0; k < n; k++) {
      const a = outline[k],
        c = outline[(k + 1) % n];
      area += a[0] * c[1] - c[0] * a[1];
    }
    const w = Math.sign(area) || 1;
    for (let k = 0; k < n; k++) {
      const a = outline[(k + n - 1) % n],
        c = outline[(k + 1) % n],
        d = [c[0] - a[0], c[1] - a[1]],
        l = Math.hypot(...d) || 1;
      N.push([(d[1] / l) * w, (-d[0] / l) * w]);
    }
    const ring = (inset, z, nz) => {
      const s = this.count,
        q = Math.sqrt(1 - nz * nz);
      for (let k = 0; k <= n; k++) {
        const a = outline[k % n],
          m = N[k % n];
        this.v(a[0] - m[0] * inset, a[1] - m[1] * inset, z, m[0] * q, m[1] * q, nz);
      }
      return s;
    };
    const s = ring(b, -depth / 2, -0.8);
    ring(0, -depth / 2 + b, -0.1);
    ring(0, depth / 2 - b, 0.1);
    ring(b, depth / 2, 0.8);
    this.grid(s, 4, n + 1);
    for (const z of [-1, 1]) {
      const m = this.v(0, 0, (depth / 2) * z, 0, 0, z),
        r = ring(b, (depth / 2) * z, z);
      for (let k = 0; k < n; k++) this.i.push(m, r + k, r + k + 1);
    }
    return this;
  }
}
