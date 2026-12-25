// Nabati: the same track, pulled tight
import { line, screw, Path } from '../track.js';
import { clamp, mix, ease, turnBy } from '../vec.js';
import { INK, YELLOW, WHITE } from '../paint.js';
import { RATE, X, Y, Z, spread, pop } from './common.js';

export default function route(M) {
  const G = M.rect('[data-rig=route]'),
    sec = M.rect('#nabati'),
    last = M.list.at(-1),
    eye = M.eye(G.cy - M.VH / 2),
    R = M.R,
    n = M.narrow,
    s = M.shape();
  const P = (u, v, z) => M.at(G.x + u * G.w, G.y + v * G.h, z, eye),
    zb = 40,
    zf = 88,
    top = 0.1,
    bot = n ? 0.74 : 0.82,
    u0 = 0.08,
    u1 = 0.92,
    K = 7;
  // Before: seven sweeps across the map. After: one line.
  const g = (bot - top) / (K - 1),
    sweeps = inset => {
      const o = [];
      for (let i = 0; i < K; i++) {
        const right = i % 2 === 0,
          z = right ? zb : zf,
          l = u0 + (i ? inset : 0),
          r = u1 - (i < K - 1 ? inset : 0),
          a = right ? l : r,
          b = right ? r : l,
          y = top + i * g;
        o.push(...line(P(a, y - g * 0.12, z), P(b, y + g * 0.12, z), 80).slice(i ? 1 : 0));
        if (i < K - 1) {
          const p = P(b, y + g * 0.12, z),
            q = P(b, y + g - g * 0.12, z);
          o.push(
            ...screw(p[0], (zb + zf) / 2, n ? 12 : 22, (zf - zb) / 2, p[1], q[1], right ? 1 : -1, 0.5, !right).slice(
              1,
            ),
          );
        }
      }
      return new Path(o);
    };
  // The first and last sweeps reach the cups; the rest are drawn in until a fifth of the whole just spans the map.
  const span = Math.hypot((u1 - u0) * G.w, (bot - top) * G.h, zf - zb) * 1.03;
  let inset = 0;
  while (inset < 0.2 && sweeps(inset).length / 5 > span) inset += 0.005;
  const A = sweeps(inset),
    Lr = A.length / 5,
    a = A.p[0],
    b = A.p.at(-1),
    m = A.n;
  // The straight run is cut to exactly a fifth of the length, by letting it sag a little.
  const sag = h =>
    new Path([
      a,
      [mix(a[0], b[0], 0.2), mix(a[1], b[1], 0.2) + h * 0.45, 52],
      [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5) + h, 66],
      [mix(a[0], b[0], 0.8), mix(a[1], b[1], 0.8) + h * 0.6, 80],
      b,
    ]);
  let lo = 0,
    hi = G.h * 0.5;
  for (let i = 0; i < 14; i++) {
    const h = (lo + hi) / 2;
    if (sag(h).length < Lr) lo = h;
    else hi = h;
  }
  const B = sag(lo),
    Bp = Array.from({ length: m }, (_, i) => {
      const o = {};
      B.at((i / (m - 1)) * B.length, o);
      return [o.x, o.y, o.z];
    });
  const shape = t => {
    const p = A.p.map((q, i) => q.map((v, k) => mix(v, Bp[i][k], t)));
    p.dense = true;
    return new Path(p);
  };
  const V = n ? 330 : 440,
    F = 9,
    main = M.lane(A, { base: V, gain: 0, grip: 6 });

  // Marbles come in along the bottom of the last section and fall into the cup at the top.
  const cup = [a[0] - 6, a[1] - R * 3.2, zb],
    e = last.end,
    off = e[0] > M.W;
  const inn = M.lane(
    off
      ? [
          [M.W + 60, cup[1] - 74, 40],
          ...line([M.W, cup[1] - 70, 40], [cup[0] + 60, cup[1] - 40, zb], 120),
          [cup[0] + 14, cup[1] - 32, zb],
          cup,
        ]
      : [
          e,
          [e[0] + 30, e[1] + 4, 44],
          ...(cup[0] > e[0] + 120
            ? line([mix(e[0], cup[0], 0.5), mix(e[1], cup[1], 0.3), 42], [cup[0] - 50, cup[1] - 46, zb], 90)
            : []),
          [cup[0] - 12, cup[1] - 30, zb],
          cup,
        ],
    { base: 220 },
  );
  const hop = [],
    st = { parts: [], y0: sec.y - 120, y1: sec.b + 60, start: inn.path.p[0], enter: x => inn.take(x) };
  inn.next = x => {
    hop.push(x);
    return true;
  };

  // Out: one marble in every few goes on to the next station, the rest have done their job.
  const bz = b[2],
    T = [b[0] + 4, b[1] + R * 3.4, bz],
    nx = M.rect('[data-rig=mono]');
  const ex = [
    [T[0] + 1, T[1], bz],
    [T[0], T[1] + 16, bz],
    [T[0] - 10, T[1] + 32, bz],
    [T[0] - 44, T[1] + 42, bz],
    ...(n
      ? line([T[0] - 110, T[1] + 50, 50], [-60, sec.b - 30, 44], 90)
      : line([T[0] - 120, T[1] + 48, 50], [nx.r + 40, sec.b - 16, 46], 100)),
  ];
  const exit = M.lane(ex, { base: 240 });
  st.end = ex.at(-1);
  exit.next = M.pass(st);
  let gone = 0,
    since = 0,
    taut = M.state.route,
    was = -1;

  // The map: shops pinned on city blocks. Each marble that arrives puts one on it.
  const rnd = spread(11),
    spots = [];
  M.paint('map', city(M, G, sec, rnd, spots));
  const pins = spots
    .map((p, i) => ({ at: M.at(p[0], p[1], 34, eye), wall: p, up: 0, on: false, i }))
    .slice(0, n ? 10 : 14);
  let shown = 0,
    began = 0,
    hold = 0,
    best = 0;
  st.before = dt => {
    since += dt;
    gone += dt;
    const flight = main.b.length,
      gap = main.L / V / F;
    if (since > gap && flight < F + 2 && main.room(R)) {
      since = Math.min(since - gap, gap);
      main.add(hop.shift() || M.ball()).v = V;
    }
    if (hop.length > 6) {
      const i = hop.findIndex(x => !x.mine);
      if (i >= 0) hop.splice(i, 1);
    }
    if (hold > 0 && (hold -= dt) <= 0) {
      for (const p of pins) p.on = false;
      shown = 0;
      began = M.time;
    }
  };
  main.next = x => {
    if (hold <= 0 && shown < pins.length) {
      pins[shown++].on = true;
      if (shown === pins.length) {
        best = M.time - began;
        hold = 1.3;
      }
    }
    if ((x.mine || gone > RATE) && exit.take(x)) gone = 0;
    return true;
  };
  st.after = dt => {
    const t = clamp(taut + (M.state.route ? 1 : -1) * dt * 1.15);
    if (t !== taut) {
      taut = t;
      const p = shape(ease(t)),
        k = p.length / main.L;
      main.path = p;
      main.L = p.length;
      for (const x of main.b) {
        x.s *= k;
        p.at(x.s, x);
      }
    }
    for (const p of pins) p.up = clamp(p.up + (p.on ? 1 : -1) * dt * (p.on ? 3.4 : 5));
    M.say('route', (hold > 0 ? best : M.time - began).toFixed(1) + ' s');
  };
  for (let i = 0; i < F; i++) main.add(M.ball(), main.L * (1 - (i + 0.5) / F)).v = V;

  /* Parts */
  M.rails(s, inn, { to: off ? 0.97 : 0.95 });
  M.rails(s, exit, { from: 0.01 });
  for (const p of pins) s.rod([p.wall[0], p.wall[1], 0], [p.at[0], p.at[1], 32], 1.7, 5);
  st.parts.push(M.part(s));
  const cups = M.shape();
  for (const [c, h] of [
    [cup, YELLOW],
    [[b[0] + 4, b[1] + R * 1.2, b[2]], WHITE],
  ])
    cups
      .paint(h)
      .place([c[0], c[1], c[2]], X, Z, [0, -1, 0])
      .turn(
        [
          [R * 1.5, -R * 1.5],
          [R * 1.7, -R * 1.4],
          [R * 3, R * 1.1],
          [R * 3.05, R * 1.35],
          [R * 2.8, R * 1.35],
          [R * 1.45, -R * 1.2],
        ],
        32,
      );
  cups.m = null;
  st.parts.push(M.part(cups));
  const disc = M.crowd(
      M.shape()
        .paint(YELLOW)
        .drum(n ? 11 : 15, 7, 2.4, 30)
        .paint(INK)
        .place([0, 0, 3.4])
        .drum(n ? 3.4 : 4.6, 2, 0.8, 16),
      20,
    ),
    wire = M.part(M.shape(), true);
  st.parts.push(disc, wire);
  st.draw = () => {
    if (taut !== was) {
      const t = M.shape();
      M.rails(t, main, { post: taut === 0 || taut === 1 ? 210 : 0 });
      wire.reshape(t);
      was = taut;
    }
    disc.clear();
    for (const p of pins) {
      if (p.up > 0.01) disc.put(...p.at, pop(p.up), turnBy(Y, (1 - p.up) * 2.4));
    }
  };
  return st;
}
// City blocks painted on the wall; the streets are the wall itself.
function city(M, G, sec, rnd, spots) {
  const n = M.narrow,
    c = n ? 78 : 118,
    cols = n ? 6 : 9,
    rows = n ? 8 : 8,
    cx = G.x + G.w * 0.52,
    cy = G.cy - sec.y,
    th = -0.13,
    cs = Math.cos(th),
    sn = Math.sin(th);
  let o = '';
  const xs = [0],
    ys = [0];
  for (let i = 0; i < cols; i++) xs.push(xs[i] + c * (0.7 + rnd() * 0.65));
  for (let i = 0; i < rows; i++) ys.push(ys[i] + c * (0.6 + rnd() * 0.6));
  const w = xs.at(-1),
    h = ys.at(-1);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const gap = n ? 6 : 9,
        g = (k, v) => (k === (n ? 3 : 4) && v ? gap * 2.4 : gap),
        x0 = xs[i] - w / 2 + g(i, 1),
        x1 = xs[i + 1] - w / 2 - gap,
        y0 = ys[j] - h / 2 + g(j, 1),
        y1 = ys[j + 1] - h / 2 - gap;
      const corner = (i === 0 || i === cols - 1) && (j === 0 || j === rows - 1);
      if (corner || rnd() < 0.05) continue;
      const p = (x, y) => [cx + x * cs - y * sn, cy + x * sn + y * cs],
        q = [p(x0, y0), p(x1, y0), p(x1, y1), p(x0, y1)],
        v = rnd();
      if (!n && Math.min(q[0][0], q[3][0]) < G.x - 24) continue;
      o += `<path d="M${q.map(a => a.map(t => t.toFixed(1)).join(' ')).join('L')}Z" fill="${v < 0.1 ? YELLOW : v < 0.34 ? '#5cc6e4' : '#fff'}"/>`;
      const m = p((x0 + x1) / 2, (y0 + y1) / 2);
      if (
        v >= 0.1 &&
        m[0] > G.x + 26 &&
        m[0] < Math.min(G.r - 20, M.W - 30) &&
        m[1] > G.y - sec.y + 60 &&
        m[1] < G.b - sec.y - 60
      )
        spots.push([m[0], m[1] + sec.y]);
    }
  for (let i = spots.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  return o;
}
