// The short version: the rules of the table are ramps
import { line, screw } from '../track.js';

export default function runs(M) {
  const rows = [...M.wall.querySelectorAll('.runs li')].map(e => M.rect(e)),
    S = M.rect('.short'),
    s = M.shape();
  const rx = Math.min(24, Math.max(9, (rows[0].x - 14) / 2)),
    l = rows[0].x - rx - 6,
    r = rows[0].r + rx + 6,
    z0 = 20,
    z1 = z0 + (M.narrow ? 32 : 38),
    zc = (z0 + z1) / 2,
    fall = M.narrow ? 4 : 8;
  const Yy = [...rows.map(q => q.y), rows.at(-1).b],
    pts = line([M.W + 90, Yy[0] - fall - 24, z0], [r, Yy[0] - fall, z0], 60);
  let front = false;
  Yy.forEach((y, i) => {
    const left = i % 2 === 0,
      a = left ? r : l,
      b = left ? l : r,
      z = front ? z1 : z0;
    pts.push(...line([a, y - fall, z], [b, y + fall, z], 90).slice(1));
    if (i < Yy.length - 1) {
      pts.push(
        ...screw(
          b,
          zc,
          rx,
          (z1 - z0) / 2,
          y + fall,
          Yy[i + 1] - fall,
          left ? -1 : 1,
          M.narrow ? 0.5 : 1.5,
          front,
        ).slice(1),
      );
      front = !front;
    }
  });
  const st = { parts: [], y0: S.y, y1: S.b + 60, start: pts[0], end: pts.at(-1) },
    lane = M.lane(pts, { base: 300 });
  lane.next = M.pass(st);
  M.rails(s, lane, { post: 230 });
  st.parts.push(M.part(s));
  st.enter = b => lane.take(b);
  return st;
}
