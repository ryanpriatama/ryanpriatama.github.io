// Contact: where every request ends up
import { line } from '../track.js';
import { clamp, norm } from '../vec.js';
import { INK, YELLOW } from '../paint.js';
import { X, Z, spread } from './common.js';

export default function bowl(M) {
  const G = M.rect('[data-rig=bowl]'),
    sec = M.rect('#contact'),
    eye = M.eye(Math.min(M.H - M.VH, G.cy - M.VH / 2)),
    n = M.narrow,
    R = M.R,
    s = M.shape(),
    rnd = spread(9);
  const Ro = Math.min(G.w * 0.36, n ? 118 : 172),
    h = Ro * 0.66,
    z = Ro + 16,
    C = M.at(G.cx, G.y + G.h * (n ? 0.56 : 0.6), z, eye),
    lip = C[1]; // C is the middle of the rim
  const mouth = [C[0] + Ro * 0.42, lip - R * 5, z];
  const y0 = n ? Math.max(G.y - 6, mouth[1] - 170) : sec.y + 40,
    inn = M.lane(
      [
        [M.W + 72, y0, 50],
        [M.W + 40, y0 + (n ? 8 : 18), 50],
        ...line([M.W - (n ? 4 : 40), y0 + (n ? 24 : 34), 60], [mouth[0] + (n ? 34 : 60), mouth[1] - 16, z - 10], 90),
        mouth,
      ],
      { base: 240 },
    );
  const st = { parts: [], y0: sec.y - 40, y1: sec.b, start: inn.path.p[0], enter: b => inn.take(b) };
  // The eye is off to one side: lean the bowl back so that it still looks level.
  const lean = p => [p[0] - ((C[0] - M.W / 2) * (p[2] - C[2])) / (M.D - C[2]), p[1], p[2]];
  // Marbles pile up like oranges on a market stall, one more for every request.
  const seats = [];
  for (let k = 0; ; k++) {
    const r = Ro * 0.9 - R - k * R * 1.75;
    if (r < R * 0.5) break;
    const y = lip + R * 0.6 - k * R * 1.62,
      d = 2 * R * 1.03,
      m = Math.ceil(r / d) + 1,
      ring = [];
    for (let i = -m; i <= m; i++)
      for (let j = -m; j <= m; j++) {
        const x = (i + (j & 1) / 2 + (k % 2) * 0.5) * d,
          w = j * d * 0.866 + (k % 2) * d * 0.289;
        if (Math.hypot(x, w) <= r) ring.push(lean([C[0] + x + rnd() - 0.5, y, C[2] + w + rnd() - 0.5]));
      }
    ring.sort((a, b) => a[2] - b[2]);
    seats.push(...ring);
  }
  const seat = p => {
    const b = M.ball();
    [b.x, b.y, b.z] = p;
    b.roll(norm([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]), rnd() * 6);
    return b;
  };
  const first = Math.round(seats.length * 0.62),
    lie = seats.slice(0, first).map(seat),
    falling = [];
  let hop = 0;
  inn.next = b => {
    const k = lie.length + falling.length;
    b.v = 0;
    falling.push({ b, v: 0, to: seats[k < seats.length ? k : seats.length - 1 - ((rnd() * 6) | 0)] });
    return true;
  };
  st.after = dt => {
    hop = Math.max(0, hop - dt * 4);
    for (const o of [...falling]) {
      const b = o.b,
        k = clamp(dt * 7);
      o.v += 1400 * dt;
      b.y += o.v * dt;
      b.x += (o.to[0] - b.x) * k;
      b.z += (o.to[2] - b.z) * k;
      b.roll(Z, -6 * dt);
      if (b.y < o.to[1]) continue;
      falling.splice(falling.indexOf(o), 1);
      [b.x, b.y, b.z] = o.to;
      hop = 1;
      M.served++;
      M.say('bowl', String(M.served));
      if (b.mine) {
        M.arrived?.(b);
        b.r = R;
        b.mine = false;
      }
      if (lie.length < seats.length) lie.push(b);
      else lie[lie.length - 1].q = b.q;
    }
  };
  M.rails(s, inn, { to: 0.985, postIf: p => p[0] > C[0] + Ro });
  st.parts.push(M.part(s));
  const wall = [],
    t = n ? 4 : 5.5;
  for (let i = 0; i <= 18; i++) {
    const a = ((i / 18) * Math.PI) / 2;
    wall.push([Math.max(0.01, Math.sin(a) * Ro), -Math.cos(a) * h]);
  }
  wall.push([Ro + t * 0.4, t * 0.8], [Ro - t * 0.2, t * 1.3], [Ro - t, t * 0.5]);
  for (let i = 17; i >= 0; i--) {
    const a = ((i / 18) * Math.PI) / 2;
    wall.push([Math.max(0.01, Math.sin(a) * (Ro - t)), -Math.cos(a) * (h - t)]);
  }
  const tilt = norm([-(C[0] - M.W / 2) / (M.D - C[2]), 0, 1]),
    b = M.shape()
      .paint(YELLOW)
      .place([C[0], lip, C[2]], X, [tilt[0] / tilt[2], 0, 1], [0, -1, 0])
      .turn(wall, 64);
  b.paint(INK)
    .place([C[0], lip + h + R * 0.8, C[2]], X, [tilt[0] / tilt[2], 0, 1], [0, -1, 0])
    .drum(Ro * 0.34, R * 1.9, 3, 40);
  b.m = null;
  st.parts.push(M.part(b));
  st.draw = put => {
    for (const q of lie) put(q, 0, q.y < lip - R ? -hop * 1.5 : 0);
    for (const o of falling) put(o.b);
  };
  return st;
}
