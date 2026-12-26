// Hero: a wire that runs round him
import { line } from '../track.js';
import { clamp, mix, turnBy, norm } from '../vec.js';
import { RATE } from './common.js';

export default function hero(M) {
  const F = M.rect('#portrait'),
    dot = M.rect('#dot'),
    H = M.rect('#top'),
    eye = M.eye(0),
    s = M.shape();
  M.face = F;
  M.faceZ = 170;
  const em = dot.w / 0.204,
    base = dot.cy + 0.648 * em,
    stacked = M.stacked,
    shelf = base + 0.3 * em,
    P = (x, y, z) => M.at(x, y, z, eye);
  const fx = k => F.x + k * F.w,
    fy = k => F.y + k * F.h,
    L = Math.max(-0.17, (14 - F.x) / F.w),
    W = M.W;
  const inY = stacked ? fy(0.315) : shelf - 0.1 * em;
  const lane = M.lane([
    ...line(P(W + 90, inY, 44), P(fx(0.02), fy(0.437), 48), 90),
    P(fx(L * 0.62), fy(0.468), 84),
    P(fx(L), fy(0.55), 158),
    P(fx(L * 0.66), fy(0.645), 232),
    P(fx(0.06), fy(0.728), 280),
    P(fx(0.27), fy(0.79), 296),
    P(fx(0.5), fy(0.843), 296),
    P(fx(0.76), fy(0.888), 270),
    P(fx(1), fy(0.916), 210),
    P(fx(1.24), fy(0.936), 140),
    ...(M.narrow
      ? [P(W + 70, fy(0.955), 90)]
      : [P(mix(fx(1.24), W + 90, 0.5), fy(0.955), 84), P(W + 90, fy(0.975), 56)]),
  ]);
  const st = { parts: [], y0: 0, y1: H.b + 200, end: lane.path.p.at(-1) };
  lane.next = M.pass(st);
  M.rails(s, lane, { postIf: p => p[0] > fx(1) || p[0] < fx(0) });
  st.parts.push(M.part(s));

  let clock = 0,
    dotY = 0,
    dotV = 0;
  const rest = {
    x: dot.cx,
    y: dot.cy,
    z: (dot.w / 2) * 0.9,
    r: dot.w / 2,
    q: turnBy(norm([1, 0.4, 0]), 1.1),
    mark: null,
  };
  st.before = dt => {
    clock += dt;
    if (clock > RATE && lane.room(M.R)) {
      clock = 0;
      lane.add(M.ball());
    }
    if (dotY < 0) {
      dotV += 2600 * dt;
      dotY += dotV * dt;
      if (dotY > 0) {
        dotY = 0;
        dotV *= -0.38;
        if (dotV > -60) dotV = 0;
        else dotY = -0.01;
      }
    }
  };
  // The dot of the i comes loose, drops on the wire and becomes the marble you follow.
  st.release = () => {
    const S = lane.path.near(p => Math.abs(p[0] - dot.cx) + (p[2] > 60 ? 1e4 : 0)),
      t = {};
    lane.path.at(S, t);
    const b = M.ball(rest.r);
    Object.assign(b, { x: rest.x, y: rest.y, z: rest.z, q: rest.q, mine: true, free: { v: 0, S, t } });
    st.loose = b;
    dotY = -(dot.cy + 80);
    dotV = 0;
    return b;
  };
  st.after = dt => {
    const b = st.loose;
    if (!b) return;
    const f = b.free;
    f.v += 1500 * dt;
    b.y += f.v * dt;
    const k = clamp((b.y - rest.y) / (f.t.y - rest.y));
    b.r = mix(rest.r, M.R * 1.4, k);
    b.z = mix(rest.z, f.t.z, k);
    b.x = mix(rest.x, f.t.x, k);
    if (b.y >= f.t.y) {
      b.y = f.t.y;
      if (!lane.b.some(o => Math.abs(o.s - f.S) < o.r + b.r + 1)) {
        st.loose = null;
        b.v = 120;
        lane.add(b, f.S);
      }
    }
  };
  st.draw = put => {
    put(rest, 0, dotY);
    if (st.loose) put(st.loose);
  };
  return st;
}
