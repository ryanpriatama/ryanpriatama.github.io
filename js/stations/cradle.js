// Education: a Newton's cradle
import { turnBy, mul, norm } from '../vec.js';
import { X, Y, Z } from './common.js';

export default function cradle(M) {
  const G = M.rect('[data-rig=cradle]'),
    sec = M.rect('#education'),
    eye = M.eye(G.cy - M.VH / 2),
    n = M.narrow,
    r = Math.min(G.w * 0.058, 34),
    L = G.h * 0.6,
    z = 74,
    dz = 34,
    s = M.shape();
  const c = M.at(G.cx, G.y + G.h * 0.12, z, eye),
    w = r * 2 * 5 + r * 3.2,
    th = n ? 2.4 : 3.4,
    st = { parts: [], y0: sec.y, y1: sec.b };
  for (const d of [-1, 1]) {
    s.bend(
      [
        [c[0] - w / 2, c[1], z + d * dz],
        [c[0] + w / 2, c[1], z + d * dz],
      ],
      th,
      8,
    );
  }
  for (const d of [-1, 1]) {
    s.rod([c[0] + (d * w) / 2, c[1], z + dz], [c[0] + (d * w) / 2, c[1], 2], th, 8);
    s.place([c[0] + (d * w) / 2, c[1], 3]).drum(th * 3.4, 6, 2, 24);
    s.m = null;
  }
  st.parts.push(M.part(s));
  const cord = M.crowd(M.shape().place([0, 0, 0], Z, X, Y).drum(1, 1, 0.1, 6), 10),
    balls = Array.from({ length: 5 }, () => {
      const b = M.ball(r);
      return b;
    });
  st.parts.push(cord);
  st.draw = put => {
    const swing = Math.cos(M.time * 3.1),
      A = 0.62;
    cord.clear();
    balls.forEach((b, i) => {
      const a = i === 0 ? Math.min(0, swing) * A : i === 4 ? Math.max(0, swing) * A : 0,
        x = c[0] + (i - 2) * r * 2.01;
      b.x = x + Math.sin(a) * L;
      b.y = c[1] + Math.cos(a) * L;
      b.z = z;
      b.q = mul(turnBy(Z, -a), turnBy(norm([1, 0.25, 0]), 1.25));
      put(b);
      for (const d of [-1, 1]) {
        const l = Math.hypot(L - r * 0.9, dz),
          tip = Math.atan2(dz, L - r * 0.9) * d,
          q = mul(turnBy(Z, -a), turnBy(X, -tip)),
          m = (L - r * 0.9) / 2;
        cord.put(x + Math.sin(a) * m, c[1] + Math.cos(a) * m, z + (d * dz) / 2, 1, q, null, 0, 0.9, l, 0.9);
      }
    });
  };
  return st;
}
