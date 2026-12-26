// Tokopedia: one broadcast, a street of shops
import { line } from '../track.js';
import { mix, norm } from '../vec.js';
import { CYAN, WHITE } from '../paint.js';
import { X, Z, spread } from './common.js';

export default function shops(M) {
  const G = M.rect('[data-rig=shops]'),
    sec = M.rect('#tokopedia'),
    eye = M.eye(G.cy - M.VH / 2),
    n = M.narrow,
    R = M.R * (n ? 0.66 : 0.74),
    s = M.shape(),
    rnd = spread(5);
  const count = n ? 5 : M.W < 1100 ? 7 : 9,
    bw = Math.min(G.w, 1240),
    cell = bw / count,
    px = cell / 2,
    x0 = G.cx - bw / 2,
    z = 24,
    at = (x, y, d = z) => M.at(x, y, d, eye);
  const K = n ? 5 : 6,
    yH = G.y + (n ? 92 : 104),
    yA = G.y + G.h * 0.66,
    yF = G.b - (n ? 40 : 46),
    yP = yH + (n ? 60 : 72),
    dy = (yA - 34 - yP) / (K - 1),
    peg = (k, j) => x0 + (j + ((K - 1 - k) % 2 ? 0 : 0.5)) * px;
  const weight = Array.from({ length: count }, (_, i) => 0.55 + 0.8 * Math.sin(((i + 0.5) / count) * Math.PI)),
    sum = weight.reduce((a, b) => a + b);
  const target = N => {
    const c = weight.map(w => Math.floor((N * w) / sum));
    let left = N - c.reduce((a, b) => a + b);
    for (let i = 0; left > 0; i = (i + 2) % count, left--) c[i]++;
    const o = [];
    c.forEach((k, i) => {
      for (let j = 0; j < k; j++) o.push(i);
    });
    for (let i = o.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      [o[i], o[j]] = [o[j], o[i]];
    }
    return o;
  };
  const inner = cell * (n ? 0.74 : 0.66),
    wide = Math.max(2, Math.floor(inner / (2 * R * 1.02))),
    slot = (bin, k) => {
      let row = 0;
      for (;;) {
        const c = wide - (row % 2);
        if (k < c) return at(x0 + (bin + 0.5) * cell + (k - (c - 1) / 2) * 2 * R * 1.03, yF - R - row * R * 1.76, z);
        k -= c;
        row++;
      }
    };

  /* One marble comes in, a crowd goes out. */
  const mouth = at(G.cx, yH - R * 4, 60);
  const inn = M.lane(
    [
      [M.W + 70, G.y - (n ? 10 : 26), 48],
      ...line([M.W, G.y - (n ? 8 : 22), 48], [mouth[0] + 70, mouth[1] - 30, 60], 110),
      [mouth[0] + 14, mouth[1] - 22, 60],
      mouth,
    ],
    { base: 260 },
  );
  const next = M.rect('#contact'),
    under = M.lane(
      [
        [M.W + 70, sec.b - 60, 40],
        [M.W + 71, mix(sec.b, next.y, 0.5), 40],
        [M.W + 72, next.y + 40, 40],
      ],
      { base: 380, gain: 60 },
    );
  under.hidden = true;
  const st = {
    parts: [],
    y0: sec.y,
    y1: sec.b + 60,
    start: inn.path.p[0],
    enter: b => inn.take(b),
    end: [M.W + 72, next.y + 40, 40],
  };
  under.next = M.pass(st);
  let phase = 0,
    clock = 9,
    todo = [],
    launched = 0,
    landed = 0,
    total = 0;
  const air = [],
    rest = [],
    fill = Array(count).fill(0),
    later = [];
  const fling = (bin, b = M.ball(R)) => {
    const step = Array.from({ length: K }, () => (rnd() < 0.5 ? -1 : 1)),
      xs = [x0 + (bin + 0.5) * cell];
    for (let k = K - 1; k >= 0; k--) xs.unshift(xs[0] - (step[k] * px) / 2);
    const off = xs[0] < x0 ? px : xs[0] > x0 + bw ? -px : 0;
    const T = 0.74 + rnd() * 0.22 + Math.abs(xs[0] - G.cx) / 3000;
    air.push({
      b,
      bin,
      xs: xs.map((x, i) => (i < K ? x + off * (1 - i / K) : x)),
      k: -1,
      t: 0,
      T,
      z: 30 + rnd() * 70,
      j: rnd() * 0.05,
    });
    b.r = b.mine ? b.r : R;
  };
  inn.next = b => {
    if (b.mine) {
      later.push({ b, t: 0 });
      return true;
    }
    later.push({ b, t: 0 });
    if (phase === 0 && clock > 1) {
      phase = 1;
      clock = 0;
      total = M.state.shops ? 129 : 80;
      todo = target(total);
      launched = landed = 0;
      fill.fill(0);
    }
    return true;
  };
  const Gv = 1500;
  st.after = dt => {
    clock += dt;
    if (phase === 1) {
      const want = Math.min(total, Math.ceil((clock / 2.3) * total));
      while (launched < want) fling(todo[launched++]);
      if (landed >= total) {
        phase = 2;
        clock = 0;
      }
    }
    if (phase === 2 && clock > 2.2) {
      phase = 3;
      clock = 0;
    }
    if (phase === 3) {
      for (let i = rest.length - 1; i >= 0; i--) {
        const b = rest[i];
        b.v += Gv * dt;
        b.y += b.v * dt;
        if (b.y > yF + 14) rest.splice(i, 1);
      }
      if (!rest.length) {
        phase = 0;
        clock = 0;
      }
    }
    for (const o of [...later]) {
      o.t += dt;
      if (o.t > 0.3 && under.room(o.b.r)) {
        later.splice(later.indexOf(o), 1);
        o.b.v = 400;
        under.add(o.b);
      }
    }
    for (let i = air.length - 1; i >= 0; i--) {
      const o = air[i],
        b = o.b;
      o.t += dt;
      let k = o.t / o.T;
      while (k >= 1) {
        o.k++;
        o.t -= o.T;
        if (o.k >= K) break;
        o.T = 0.155 + o.j;
        k = o.t / o.T;
        if (o.k === K - 1) {
          o.end = slot(o.bin, fill[o.bin]++);
          o.from = at(o.xs[K - 1], yP + (K - 1) * dy - R - 5);
          o.T = Math.sqrt((2 * Math.max(20, o.end[1] - o.from[1] + 16)) / Gv) + 0.06;
          k = o.t / o.T;
        }
      }
      if (o.k >= K) {
        [b.x, b.y, b.z] = o.end;
        b.v = 0;
        rest.push(b);
        air.splice(i, 1);
        landed++;
        continue;
      }
      if (o.k < 0) {
        const a = at(G.cx, yH - R * 3, 62),
          c = at(o.xs[0], yP - R - 5),
          vy = (c[1] - a[1] - (Gv * o.T * o.T) / 2) / o.T;
        b.x = mix(a[0], c[0], k);
        b.y = a[1] + vy * o.t + (Gv * o.t * o.t) / 2;
        b.z = mix(a[2], c[2], k) + Math.sin(k * Math.PI) * o.z;
      } else if (o.k < K - 1) {
        const a = at(o.xs[o.k], yP + o.k * dy - R - 5),
          c = at(o.xs[o.k + 1], yP + (o.k + 1) * dy - R - 5);
        b.x = mix(a[0], c[0], k);
        b.y = mix(a[1], c[1], k * k) - 4 * k * (1 - k) * 7;
        b.z = z;
      } else {
        b.x = mix(o.from[0], o.end[0], Math.min(1, k * 1.6));
        b.y = mix(o.from[1], o.end[1], k * k) - 4 * k * (1 - k) * 6;
        b.z = z;
      }
      b.roll(Z, (o.k < 0 ? 4 : 7) * dt * (o.xs[Math.max(1, o.k + 1)] > b.x ? 1 : -1));
    }
    if (phase) M.say('shops', String(landed));
  };

  /* Parts */
  M.rails(s, inn, { to: 0.97 });
  for (let k = 0; k < K; k++)
    for (let j = 0; ; j++) {
      const x = peg(k, j);
      if (x > x0 + bw + 1) break;
      const p = at(x, yP + k * dy, z);
      s.place([p[0], p[1], (z + 9) / 2]).drum(n ? 2.8 : 4, z + 9, 1.6, 12);
    }
  s.m = null;
  for (let i = 0; i <= count; i++) {
    const a = at(x0 + i * cell, yA + 10, z),
      b = at(x0 + i * cell, yF, z);
    s.rod(a, b, n ? 1.8 : 2.5);
  }
  const f0 = at(x0 - 12, yF, z),
    f1 = at(x0 + bw + 12, yF, z);
  s.paint(WHITE)
    .place([(f0[0] + f1[0]) / 2, f0[1] + (n ? 13 : 16), 46])
    .box(f1[0] - f0[0], n ? 26 : 32, 84, 5);
  s.m = null;
  st.parts.push(M.part(s));
  const horn = M.shape()
    .paint(CYAN)
    .place(at(G.cx, yH + (n ? 6 : 10), 62), X, Z, [0, -1, 0])
    .turn(
      [
        [R * 1.2, -R * 3],
        [R * 2, -R * 2.9],
        [R * 2.2, 0],
        [R * 3.3, R * 2.6],
        [R * 5, R * 4.4],
        [R * 5.05, R * 4.8],
        [R * 4.6, R * 4.8],
        [R * 3, R * 2.8],
        [R * 1.7, 0],
        [R * 1.5, -R * 1],
      ],
      40,
    );
  horn.m = null;
  st.parts.push(M.part(horn));
  // awnings: striped tongues, five to a shop
  const tongue = (w, h) => {
    const o = [
      [-w / 2, -h / 2],
      [w / 2, -h / 2],
      [w / 2, h / 2 - w / 2],
    ];
    for (let i = 1; i < 10; i++) {
      const a = (i / 10) * Math.PI;
      o.push([(Math.cos(a) * w) / 2, h / 2 - w / 2 + (Math.sin(a) * w) / 2]);
    }
    o.push([-w / 2, h / 2 - w / 2]);
    return o;
  };
  const ts = n ? 4 : 6,
    tw = (cell * 0.94) / ts,
    th = n ? 40 : 54,
    aw = M.shape();
  for (let i = 0; i < count; i++)
    for (let j = 0; j < ts; j++) {
      const p = at(x0 + i * cell + cell * 0.03 + (j + 0.5) * tw, yA + th * 0.42, 78);
      aw.paint((j + i) % 2 ? WHITE : CYAN)
        .place(p, X, norm([0, 0.93, 0.36]), norm([0, -0.36, 0.93]))
        .plate(tongue(tw * 0.985, th), 5, 1.4);
    }
  aw.m = null;
  st.parts.push(M.part(aw));
  st.draw = () => {
    M.each(air.map(o => o.b));
    M.each(rest);
  };
  const rings = Array.from(
    { length: n ? 5 : 7 },
    (_, i) =>
      `<circle cx="${G.cx - sec.x}" cy="${yH - sec.y}" r="${(i + 1) * (n ? 62 : 104) - 20}" fill="none" stroke="#fff" stroke-opacity="${[1, 0.9, 0.72, 0.56, 0.42, 0.3, 0.22][i]}" stroke-width="${n ? 14 : 24}"/>`,
  ).join('');
  M.paint(
    'shops',
    rings +
      Array.from(
        { length: count },
        (_, i) =>
          `<rect x="${x0 + i * cell + 3 - sec.x}" y="${yA - sec.y}" width="${cell - 6}" height="${yF - yA}" fill="#fff"/>`,
      ).join(''),
  );
  return st;
}
