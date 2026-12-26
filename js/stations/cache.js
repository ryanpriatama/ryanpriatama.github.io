// PNM: a queue in front of a wheel, and a shorter way round
import { line, screw } from '../track.js';
import { clamp, mix, ease, turnBy, STILL } from '../vec.js';
import { CYAN, WHITE, rgb } from '../paint.js';
import { RATE, TAU, Z, BLACK } from './common.js';

export default function cache(M) {
  const G = M.rect('[data-rig=cache]'),
    sec = M.rect('#pnm'),
    last = M.list.at(-1),
    eye = M.eye(G.cy - M.VH / 2),
    R = M.R,
    s = M.shape();
  const P = (u, v, z) => M.at(G.x + u * G.w, G.y + v * G.h, z, eye),
    n = M.narrow,
    z = 62;
  const Rw = Math.min(G.w * 0.185, G.h * 0.205),
    C = P(n ? 0.72 : 0.745, n ? 0.43 : 0.45, z),
    a0 = (233 / 180) * Math.PI,
    a1 = (24 / 180) * Math.PI + TAU,
    on = (a, r = Rw) => [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r, z];
  const J = P(n ? 0.16 : 0.165, 0.12, z),
    gate = on(a0),
    out = on(a1),
    Q = P(n ? 0.3 : 0.28, n ? 0.885 : 0.87, 108);

  // In: drop off the end of the table, then a curve to the junction.
  const e = last.end,
    gx = Math.max(R + 1, Math.min(e[0] - R, J[0] - 70));
  const drop = M.lane(
    [
      [e[0], e[1], e[2]],
      [mix(e[0], gx, 0.6), e[1] + 10, mix(e[2], z, 0.1)],
      [gx, e[1] + 46, mix(e[2], z, 0.3)],
      ...line([gx, e[1] + 100, mix(e[2], z, 0.4)], [gx, J[1] - 64, z], 120),
    ],
    { base: 120, gain: 700, grip: 2.4 },
  );
  const into = M.lane([
    [gx, J[1] - 64, z],
    [gx + 5, J[1] - 40, z],
    [gx + 22, J[1] - 16, z],
    [mix(gx, J[0], 0.66), J[1] - 4, z],
    J,
  ]);
  const queue = M.lane(
    [J, ...line([J[0] + 34, J[1] + 8, z], [gate[0] - 40, gate[1] - 9, z], 60), [gate[0] - 1, gate[1], z]],
    { base: 210, gain: 500 },
  );
  queue.stop = queue.L;
  const back = M.lane(
    [
      out,
      [out[0] - 12, out[1] + 30, z],
      ...(() => {
        const y0 = Math.max(out[1] + 78, C[1] + Rw + 4 * R),
          xl = Q[0] - (n ? 20 : 34);
        return [
          [mix(out[0], C[0], 0.35), y0, z],
          ...line([C[0], y0 + 9, z], [xl, Q[1] - (n ? 34 : 46), z], 70),
          ...screw(xl, (z + 108) / 2, n ? 16 : 26, (108 - z) / 2, Q[1] - (n ? 34 : 46), Q[1] - 6, -1, 0.5).slice(1),
          Q,
        ];
      })(),
    ],
    { base: 210 },
  );
  const short = M.lane(
    [
      [J[0], J[1], z],
      [J[0] + 9, J[1] + 9, z],
      [J[0] + 14, J[1] + 36, z],
      ...line([J[0] + 14, J[1] + 70, z + 4], [J[0] + 14, Q[1] - 74, 104], 90),
      [J[0] + 19, Q[1] - 38, 107],
      [J[0] + 40, Q[1] - 11, 108],
      Q,
    ],
    { base: 230, gain: 560 },
  );
  const nx = M.rect('[data-rig=route]'),
    end = n ? [M.W + 60, sec.b - 26, 40] : [nx.x - 96, sec.b - 22, 46];
  const exit = M.lane(
    [Q, ...line([Q[0] + 40, Q[1] + 5, 104], [mix(Q[0], end[0], 0.6), mix(Q[1], end[1], 0.62), 70], 90), end],
    { base: 230 },
  );
  const st = { parts: [], y0: sec.y - 120, y1: sec.b + 80, start: drop.path.p[0], end, enter: b => drop.take(b) };
  exit.next = M.pass(st);
  drop.next = b => into.take(b);

  /* Which way? One marble in five is already in the cache. */
  let k = 0;
  const trips = [];
  into.next = b => {
    if (M.state.cache && (k + 1) % 5 === 0) {
      if (!short.take(b)) return false;
    } else if (!queue.take(b)) return false;
    k++;
    b.t = M.time;
    return true;
  };
  back.next = short.next = b => {
    if (!exit.take(b)) return false;
    if (b.t) {
      trips.push(M.time - b.t);
      if (trips.length > 5) trips.shift();
    }
    return true;
  };

  /* The database wheel: one marble to a pocket. Cached requests skip it, a fifth of the load,
     and that is enough to clear the queue: the average trip drops by about 45%. */
  const N = 10,
    pocket = Array(N).fill(null);
  let turn = 0,
    grown = -1,
    grow = M.state.cache;
  st.after = dt => {
    const q = queue.b.length,
      // With the cache on, what is left of the queue clears quickly and then stays short.
      cached = q > 2 ? 1.7 : M.stacked ? 0.88 : n ? 0.92 : 0.985,
      w = (TAU / N / RATE) * (M.state.cache ? cached : clamp(1 + (q - 5) * 0.07, 0.5, 1.7)),
      d = w * dt;
    for (let i = 0; i < N; i++) {
      const a = (turn + (i / N) * TAU) % TAU,
        b = pocket[i];
      if (!b) {
        const f = queue.b[0];
        if (f && f.s >= queue.L - 2 && a <= a0 && a + d > a0 && (M.state.cache || q > 3 || f.mine)) {
          queue.b.shift();
          pocket[i] = f;
          f.a = a0;
        }
      } else {
        b.a += d;
        [b.x, b.y, b.z] = on(b.a);
        b.roll(Z, d);
        if (b.a >= a1) {
          if (back.room(b.r)) {
            pocket[i] = null;
            b.v = 160;
            back.add(b);
          }
        }
      }
    }
    turn = (turn + d) % TAU;
    grow = clamp(grow + (M.state.cache ? 1 : -1) * dt * 1.7);
    if (trips.length) M.say('cache', (trips.reduce((a, b) => a + b) / trips.length).toFixed(1) + ' s');
  };
  for (let i = 0; i < 5; i++) {
    const b = M.ball();
    b.t = 0;
    queue.add(b, queue.L - 2 - i * (2 * R + 1));
  }

  /* Parts */
  for (const [l, o] of [
    [into, { post: 0 }],
    [queue, {}],
    [back, { from: 0.02 }],
    [exit, {}],
  ])
    M.rails(s, l, o);
  s.bend(
    Array.from({ length: 40 }, (_, i) => on(mix(a0 + 0.22, a1 - 0.1, i / 39), Rw + R * 1.45)),
    R * 0.2,
  ); // a guard round the rim
  for (const a of [a0 + 0.6, a0 + 1.5, a1 - 0.5]) {
    const p = on(a, Rw + R * 1.45);
    s.rod(p, [p[0], p[1], 2], R * 0.17, 5);
  }
  s.place([C[0], C[1], z / 2])
    .drum(R * 1.1, z, 2, 20)
    .place([C[0], C[1], 3])
    .drum(R * 3, 6, 2, 30);
  s.m = null;
  st.parts.push(M.part(s));
  const hands = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU,
      rn = R * 1.12,
      d = Math.asin(rn / Rw),
      Ro = Rw + R * 0.5;
    for (let j = 0; j < 4; j++) hands.push([a - Math.PI / N + (j / 3) * (Math.PI / N - d), Ro]);
    for (let j = 0; j <= 10; j++) {
      const t = -d + (2 * d * j) / 10;
      hands.push([a + t, Rw * Math.cos(t) - Math.sqrt(Math.max(0, rn * rn - (Rw * Math.sin(t)) ** 2))]);
    }
    for (let j = 0; j < 3; j++) hands.push([a + d + (j / 3) * (Math.PI / N - d), Ro]);
  }
  const wheel = M.crowd(
    M.shape()
      .paint(CYAN)
      .plate(
        hands.map(([a, r]) => [Math.cos(a) * r, Math.sin(a) * r]),
        R * 1.7,
        2.2,
      ),
    1,
  );
  const hub = M.crowd(
      M.shape()
        .paint(WHITE)
        .drum(Rw * 0.56, 10, 3, 44),
      1,
    ),
    dish = M.crowd(
      M.shape()
        .paint(WHITE)
        .drum(R * 2.7, 9, 3, 36),
      1,
    );
  st.parts.push(wheel, hub, dish);
  // The short way is only there with the cache on: it grows out of the junction.
  const track = M.part(M.shape(), true);
  st.parts.push(track);
  st.draw = () => {
    if (grow !== grown) {
      grown = grow;
      const t = M.shape();
      if (grow > 0.01) M.rails(t, short, { to: ease(grow), post: 0 });
      track.reshape(t);
    }
    wheel.clear();
    wheel.put(...C, 1, turnBy(Z, turn));
    hub.clear();
    hub.put(C[0], C[1], z + (R * 1.7) / 2 + 4, 1, STILL);
    M.print('Database', C[0], C[1], z + (R * 1.7) / 2 + 10, Rw * 0.3, STILL, BLACK);
    const j = [J[0] + 6, J[1] + R * 2.2];
    dish.clear();
    dish.put(j[0], j[1], 22, 1, turnBy(Z, 0), rgb(M.state.cache ? CYAN : WHITE), 1);
    M.each(pocket);
  };
  const c = [G.x + G.w * (n ? 0.72 : 0.745) - sec.x, G.y + G.h * (n ? 0.43 : 0.45) - sec.y];
  M.paint('cache', `<circle cx="${c[0]}" cy="${c[1]}" r="${Rw * 1.42}" fill="#fff"/>`);
  return st;
}
