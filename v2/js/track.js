// Tracks and the marbles on them. A marble is a bead on a curve: slope speeds it
// up, drag holds it back, and it can never pass the one in front.
import { cross, norm, sub, mix, clamp, turnBy, mul } from './vec.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// A smooth curve through the points (centripetal Catmull-Rom, so tight turns do not loop).
function smooth(P) {
  const E = [P[0].map((v, k) => 2 * v - P[1][k]), ...P, P.at(-1).map((v, k) => 2 * v - P.at(-2)[k])],
    out = [];
  for (let i = 1; i < E.length - 2; i++) {
    const [a, b, c, d] = [E[i - 1], E[i], E[i + 1], E[i + 2]];
    const t1 = Math.sqrt(dist(a, b)) || 1e-3,
      t2 = t1 + (Math.sqrt(dist(b, c)) || 1e-3),
      t3 = t2 + (Math.sqrt(dist(c, d)) || 1e-3);
    const n = Math.max(1, Math.ceil(dist(b, c) / 4));
    for (let k = 0; k < n; k++) {
      const t = mix(t1, t2, k / n),
        q = [0, 0, 0];
      for (let m = 0; m < 3; m++) {
        const A1 = ((t1 - t) * a[m] + t * b[m]) / t1,
          A2 = ((t2 - t) * b[m] + (t - t1) * c[m]) / (t2 - t1),
          A3 = ((t3 - t) * c[m] + (t - t2) * d[m]) / (t3 - t2);
        const B1 = ((t2 - t) * A1 + t * A2) / t2,
          B2 = ((t3 - t) * A2 + (t - t1) * A3) / (t3 - t1);
        q[m] = ((t2 - t) * B1 + (t - t1) * B2) / (t2 - t1);
      }
      out.push(q);
    }
  }
  out.push(P.at(-1));
  return out;
}

export class Path {
  constructor(points, step = 6) {
    const D = points.dense ? points : smooth(points),
      S = [0];
    for (let i = 1; i < D.length; i++) S.push(S[i - 1] + dist(D[i], D[i - 1]));
    const L = S.at(-1),
      n = Math.max(3, Math.round(L / step) + 1);
    this.length = L;
    this.n = n;
    this.step = L / (n - 1);
    this.p = [];
    for (let i = 0, j = 0; i < n; i++) {
      const s = i * this.step;
      while (j < D.length - 2 && S[j + 1] < s) j++;
      const k = clamp((s - S[j]) / (S[j + 1] - S[j] || 1)),
        a = D[j],
        b = D[j + 1];
      this.p.push([mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]);
    }
    // Along (t), across the rails (b) and away from them (u).
    this.t = this.p.map((_, i) => norm(sub(this.p[Math.min(i + 1, n - 1)], this.p[Math.max(i - 1, 0)])));
    const B = this.t.map(t => {
      const c = cross(t, [0, -1, 0]),
        l = Math.hypot(...c);
      return l > 0.1 ? c.map(v => v / l) : null;
    }); // upright stretches borrow from their neighbours
    for (let i = 1; i < n; i++) B[i] ||= B[i - 1];
    for (let i = n - 2; i >= 0; i--) B[i] ||= B[i + 1];
    this.b = B.map(b => b || [0, 0, -1]);
    this.u = this.t.map((t, i) => norm(cross(this.b[i], t)));
  }
  at(s, o) {
    const f = clamp(s / this.step, 0, this.n - 1.001),
      i = f | 0,
      k = f - i,
      a = this.p[i],
      b = this.p[i + 1];
    o.x = a[0] + (b[0] - a[0]) * k;
    o.y = a[1] + (b[1] - a[1]) * k;
    o.z = a[2] + (b[2] - a[2]) * k;
    return i;
  }
  near(test) {
    let best = 0,
      d = Infinity;
    this.p.forEach((p, i) => {
      const e = test(p);
      if (e < d) {
        d = e;
        best = i;
      }
    });
    return best * this.step;
  }
}

/* ---------- ways to draw a run ---------- */
export const line = (a, b, every = 70) => {
  const n = Math.max(1, Math.round(dist(a, b) / every)),
    o = [];
  for (let i = 0; i <= n; i++) o.push(a.map((v, k) => mix(v, b[k], i / n)));
  return o;
};
// A corkscrew round an upright axis at (x, z): from the wall side to the front, or back again.
export function screw(x, z, rx, rz, y0, y1, dir, turns, front = false) {
  const n = Math.round(turns * 14),
    a0 = front ? Math.PI / 2 : -Math.PI / 2,
    w = front ? -dir : dir,
    o = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (w * turns * 2 * Math.PI * i) / n;
    o.push([x + rx * Math.cos(a), mix(y0, y1, i / n), z + rz * Math.sin(a)]);
  }
  return o;
}

/* ---------- two rails, ties under them, and posts back to the wall ---------- */
export function rails(shape, path, { r, from = 0, to = 1, tie = 38, post = 170, postIf = null }) {
  const w = r * 0.2,
    g = r * 0.64,
    h = Math.sqrt((r + w) ** 2 - g * g),
    i0 = Math.round(from * (path.n - 1)),
    i1 = Math.max(i0 + 1, Math.round(to * (path.n - 1)));
  const A = [],
    C = [],
    side = [],
    top = [],
    at = (i, k) => path.p[i].map((v, m) => v - path.u[i][m] * h + path.b[i][m] * g * k);
  for (let i = i0; i <= i1; i++) {
    A.push(at(i, 1));
    C.push(at(i, -1));
    side.push(path.b[i]);
    top.push(path.u[i]);
  }
  shape.wire(A, side, top, w, 7).wire(C, side, top, w, 7);
  const under = (i, d) => path.p[i].map((v, m) => v - path.u[i][m] * (h + d));
  const te = Math.max(2, Math.round(tie / path.step)),
    pe = Math.max(4, Math.round(post / path.step));
  for (let i = i0 + (te >> 1); i < i1; i += te) shape.bend([at(i, 1), under(i, w * 0.9), at(i, -1)], w * 0.72, 5);
  if (post)
    for (let i = i0 + (pe >> 1); i < i1; i += pe) {
      const p = under(i, w * 1.6),
        z = path.p[i][2];
      if (z < 12 || z > 72 || Math.abs(path.t[i][1]) > 0.93 || (postIf && !postIf(path.p[i]))) continue;
      shape.rod(p, [p[0], p[1], 2], w * 0.8, 5);
      const m = shape.m;
      shape.place([p[0], p[1], 2]).drum(r * 0.42, 4, 1.4, 12);
      shape.m = m;
    }
}

/* ---------- marbles ---------- */
export class Ball {
  constructor(r) {
    this.r = r;
    this.s = 0;
    this.v = 0;
    this.x = this.y = this.z = 0;
    this.q = [0, 0, 0, 1];
    this.mark = null;
    this.t = 0;
  }
  roll(axis, a) {
    const q = mul(turnBy(axis, a), this.q),
      l = Math.hypot(...q);
    this.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
}

export class Lane {
  constructor(path, { base = 170, gain = 880, grip = 1.7, next = null } = {}) {
    this.path = path;
    this.L = path.length;
    this.base = base;
    this.gain = gain;
    this.grip = grip;
    this.next = next;
    this.b = [];
    this.stop = Infinity; // front marble first; nothing may pass `stop`
  }
  room(r) {
    const l = this.b.at(-1);
    return !l || l.s > l.r + r + 1;
  }
  add(ball, s = 0) {
    ball.s = s;
    let i = this.b.length;
    while (i > 0 && this.b[i - 1].s < s) i--;
    this.b.splice(i, 0, ball);
    this.path.at(s, ball);
    return ball;
  }
  take(ball) {
    if (!this.room(ball.r)) return false;
    this.add(ball);
    return true;
  }
  step(dt) {
    const { path, b } = this;
    let lim = Math.min(this.stop, this.L),
      vf = 0;
    for (let i = 0; i < b.length; i++) {
      const a = b[i],
        k = Math.min(path.n - 1, (a.s / path.step) | 0);
      const tv = this.base + this.gain * Math.max(-0.12, path.t[k][1]);
      a.v += (Math.max(tv, 40) - a.v) * Math.min(1, this.grip * dt);
      let s = a.s + a.v * dt;
      if (s > lim) {
        s = Math.max(a.s, lim);
        if (i || s < this.L) a.v = Math.min(a.v, vf);
      }
      if (s > a.s) a.roll(cross(path.u[k], path.t[k]), (s - a.s) / a.r);
      a.s = s;
      path.at(s, a);
      lim = s - a.r - (b[i + 1]?.r || 0) - 0.7;
      vf = a.v;
    }
    while (b.length && b[0].s >= this.L - 0.01 && this.next) {
      const a = b.shift();
      if (this.next(a) === false) {
        b.unshift(a);
        break;
      }
    }
  }
}
