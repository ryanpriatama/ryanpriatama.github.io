// The stack: a mobile, every arm in balance
import { mix, turnBy, STILL } from '../vec.js';
import { INK, CYAN, YELLOW } from '../paint.js';
import { TAU, X, Y, Z, BLACK } from './common.js';

// Each arm hangs from its middle. An end carries a plate or the next arm.
const plates = [
  // name, x, y, size, colour, lettering
  ['Go', 0.135, 0.325, 0.118, YELLOW, 0.092],
  ['gRPC', 0.905, 0.285, 0.078, CYAN, 0.044],
  ['Redis', 0.43, 0.335, 0.072, CYAN, 0.042],
  ['Kafka', 0.69, 0.345, 0.076, YELLOW, 0.044],
  ['MongoDB', 0.115, 0.69, 0.08, INK, 0.034],
  ['ScyllaDB', 0.51, 0.64, 0.084, INK, 0.034],
  ['Cassandra', 0.335, 0.8, 0.082, YELLOW, 0.031],
  ['Grafana', 0.88, 0.64, 0.08, INK, 0.036],
  ['Jaeger', 0.69, 0.8, 0.074, CYAN, 0.04],
];
export default function mobile(M) {
  const G = M.rect('[data-rig=mobile]'),
    sec = M.rect('#stack'),
    eye = M.eye(G.cy - M.VH / 2),
    n = M.narrow,
    w = G.w,
    h = Math.min(G.h, w * 1.06),
    z = n ? 58 : 92,
    P = (u, v) => M.at(G.x + u * w, G.y + v * h, z, eye);
  const st = { parts: [], y0: sec.y, y1: sec.b },
    thin = n ? 1.1 : 1.6,
    thick = n ? 1.7 : 2.6;
  // arms: 0 root, 1 left, 2 left-right, 3 right, 4 right-left, then the lower ones
  const tree = [
    { at: [0.48, 0.035], l: [0.235, 0.07, { arm: 1 }], r: [0.735, 0.05, { arm: 2 }] },
    { at: [0.235, 0.125], l: [0.135, 0.15, { plate: 0 }], r: [0.345, 0.118, { arm: 3 }] },
    { at: [0.735, 0.105], l: [0.61, 0.13, { arm: 4 }], r: [0.905, 0.125, { plate: 1 }] },
    { at: [0.345, 0.175], l: [0.285, 0.2, { arm: 5 }], r: [0.43, 0.168, { plate: 2 }] },
    { at: [0.61, 0.185], l: [0.555, 0.205, { arm: 6 }], r: [0.67, 0.195, { plate: 3 }] },
    { at: [0.285, 0.5], l: [0.115, 0.53, { plate: 4 }], r: [0.345, 0.49, { plate: 6 }] },
    { at: [0.555, 0.455], l: [0.51, 0.48, { plate: 5 }], r: [0.78, 0.44, { arm: 7 }] },
    { at: [0.78, 0.485], l: [0.69, 0.515, { plate: 8 }], r: [0.85, 0.475, { plate: 7 }] },
  ];
  const wires = tree.map(t => {
    const a = P(...t.at),
      q = [t.l, t.r].map(e => P(e[0], e[1])),
      d = q.map(p => [p[0] - a[0], p[1] - a[1]]);
    const s = M.shape(),
      lift = 7 + (d[1][0] - d[0][0]) * 0.05,
      pts = [];
    for (let i = 0; i <= 18; i++) {
      const k = i / 18,
        x = mix(d[0][0], d[1][0], k),
        y = mix(d[0][1], d[1][1], k) - Math.sin(k * Math.PI) * lift * 0.6;
      pts.push([x, y, 0]);
    }
    let best = pts.reduce((m, p) => (Math.abs(p[0]) < Math.abs(m[0]) ? p : m));
    const dy = best[1];
    for (const p of pts) p[1] -= dy;
    d[0][1] -= dy;
    d[1][1] -= dy;
    s.bend(pts, thick, 7);
    s.bend(
      Array.from({ length: 13 }, (_, i) => {
        const f = (i / 12) * TAU;
        return [Math.sin(f) * thick * 2.2, -thick * 2.2 + Math.cos(f) * thick * 2.2, 0];
      }),
      thick * 0.6,
      5,
    );
    for (const e of d)
      s.place([e[0], e[1] + thick * 2.4, 0]).bend(
        Array.from({ length: 13 }, (_, i) => {
          const f = (i / 12) * TAU;
          return [Math.sin(f) * thick * 2.2, Math.cos(f) * thick * 2.2, 0];
        }),
        thick * 0.6,
        5,
      );
    s.m = null;
    const c = M.crowd(s, 1);
    st.parts.push(c);
    return { c, d, a };
  });
  const string = M.crowd(M.shape().place([0, 0, 0], Z, X, Y).drum(1, 1, 0.1, 6), 20);
  st.parts.push(string);
  const egg = (r, k) =>
    Array.from({ length: 56 }, (_, i) => {
      const f = (i / 56) * TAU,
        q = r * (1 + 0.075 * Math.cos(f - k) + 0.055 * Math.cos(2 * f + k * 2.1) + 0.03 * Math.cos(3 * f + k));
      return [Math.cos(f) * q, Math.sin(f) * q];
    });
  const discs = plates.map((p, i) => {
    const r = p[3] * w,
      o = egg(r, i * 1.7 + 0.6),
      top = Math.min(...o.filter(q => Math.abs(q[0]) < r * 0.14).map(q => q[1]));
    const c = M.crowd(
      M.shape()
        .paint(p[4], 0.8)
        .plate(o, n ? 4 : 6, 1.6),
      1,
    );
    st.parts.push(c);
    return { c, p, r, top, x: 0, y: 0, z: 0, kick: 0, spin: 0 };
  });
  st.after = dt => {
    for (const d of discs) d.kick *= Math.exp(-dt * 1.1);
  };
  st.kick = (i, k = 1) => {
    discs[i].kick = Math.min(1.6, discs[i].kick + k);
  };
  st.hit = (x, y) =>
    discs.findIndex(d => {
      const k = 1 / (1 - d.z / M.D);
      return Math.hypot(M.W / 2 + (d.x - M.W / 2) * k - x, d.sy - y) < d.r * k;
    });
  st.draw = () => {
    const t = M.time,
      wind = M.wind || 0;
    string.clear();
    const walk = (i, x, y, zz) => {
      const a = wires[i],
        th = (0.2 + 0.05 * (i % 3)) * Math.sin(t * (0.36 + 0.06 * i) + i * 1.9) + wind * 0.0009 * (i % 2 ? 1 : -1),
        c = Math.cos(th),
        s = Math.sin(th);
      a.c.clear();
      a.c.put(x, y, zz, 1, turnBy(Y, -th));
      [tree[i].l, tree[i].r].forEach((e, k) => {
        const ex = x + a.d[k][0] * c,
          ey = y + a.d[k][1] + thick * 4.4,
          ez = zz + a.d[k][0] * s,
          w0 = e[2];
        if (w0.arm) {
          const b = wires[w0.arm],
            len = b.a[1] - (a.a[1] + a.d[k][1]) - thick * 4;
          string.put(ex, ey + len / 2, ez, 1, STILL, null, 0, thin, len, thin);
          walk(w0.arm, ex, ey + len, ez);
        } else {
          const d = discs[w0.plate],
            cy = P(d.p[1], d.p[2])[1],
            len = cy + d.top - (a.a[1] + a.d[k][1]) - thick * 3,
            f = 0.3 * Math.sin(t * (0.5 + 0.07 * w0.plate) + w0.plate * 2.3) + d.spin;
          string.put(ex, ey + len / 2, ez, 1, STILL, null, 0, thin, len, thin);
          d.x = ex;
          d.y = ey + len - d.top;
          d.z = ez;
          d.f = f;
          d.sy = (d.y - M.vy) / (1 - ez / M.D) + M.vy;
        }
      });
    };
    const r = wires[0].a;
    {
      const y = n ? G.y - 14 : sec.y + 12;
      string.put(r[0], (r[1] + y) / 2, r[2], 1, STILL, null, 0, thin, r[1] - y, thin);
    }
    walk(0, ...r);
    for (const d of discs) {
      d.spin = Math.sin(t * 5.2) * 0.62 * d.kick;
      const q = turnBy(Y, -d.f),
        k = (n ? 4 : 6) / 2 + 1;
      d.c.clear();
      d.c.put(d.x, d.y, d.z, 1, q);
      const ink = d.p[4] === INK ? [1, 1, 1] : BLACK;
      M.print(
        d.p[0],
        d.x + Math.sin(d.f) * k,
        d.y + d.p[5] * w * 0.06,
        d.z + Math.cos(d.f) * k,
        d.p[5] * w * 1.34,
        q,
        ink,
      );
    }
  };
  return st;
}
