// Notification: one marble into the log, four out
import { line } from '../track.js';
import { mix, turnBy, STILL } from '../vec.js';
import { INK, CYAN, YELLOW, WHITE } from '../paint.js';
import { X, Y, Z } from './common.js';

export default function fan(M) {
  const G = M.rect('[data-rig=fan]'),
    sec = M.rect('#notification'),
    last = M.list.at(-1),
    eye = M.eye(G.cy - M.VH / 2),
    R = M.R,
    n = M.narrow,
    s = M.shape();
  const sw = n ? Math.min(78, G.w * 0.118) : Math.min(92, G.w / 8),
    gp = n ? 5 : 8,
    r0 = n ? 12 : 22,
    z = n ? 44 : 58,
    left = G.x + (n ? 30 : 46),
    top = G.y + (n ? 52 : 66),
    Cx = left + 4 * sw + r0,
    Cy = top + (n ? 60 : 104);
  const names = ['Email', 'SMS', 'Push', 'In-app'],
    rad = i => r0 + (3 - i) * sw + sw / 2,
    px = (x, y, d) => M.at(x, y, d, eye);
  const bx = Math.min(Cx + (n ? G.w * 0.09 : Math.min(150, G.w * 0.2)), M.W - 12 - (n ? R * 4.7 : 74) - sw * 1.42);
  // paint: four bands turn the corner together
  const bands = names
    .map((_, i) => {
      const r = rad(i),
        y = Cy + r - sec.y,
        x = Cx - r;
      return `<path d="M${x} ${top - sec.y}V${Cy - sec.y}A${r} ${r} 0 0 0 ${Cx} ${y}H${M.W + 40}" fill="none" stroke="${i % 2 ? YELLOW : CYAN}" stroke-width="${sw - gp}"/><text x="${bx + (n ? R * 4.7 : 74)}" y="${y + sw * 0.17}" font-size="${sw * 0.47}" class="on">${names[i]}</text>`;
    })
    .join('');
  M.paint('fan', bands);
  const log = { x0: left - sw * 0.62, x1: Cx + (n ? 0 : 14), r: n ? 20 : 30 },
    ly = top,
    yo = ly + log.r + R * 0.6;
  const lanes = names.map((_, i) => {
    const r = rad(i),
      x = Cx - r,
      pts = [px(x - 1.2, yo, z), px(x - 0.6, mix(yo, Cy, 0.5), z)];
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI - ((k / 8) * Math.PI) / 2;
      pts.push(px(Cx + Math.cos(a) * r, Cy + Math.sin(a) * r * 0.97, z));
    }
    pts.push(...line(px(Cx + 26, Cy + r * 0.97 + 1.5, z), px(bx, Cy + r + 1, z), 60));
    return M.lane(pts, { base: 170, gain: 420 });
  });
  // in from the left, out at the far end of the log, off the page
  const e = last.end,
    off = e[0] > M.W,
    hole = px(log.x0 + 16, ly - log.r - R * 1.1, z);
  const inn = M.lane(
    off
      ? [[-60, hole[1] - 46, 40], [-20, hole[1] - 38, z], [hole[0] - 14, hole[1] - 20, z], hole]
      : [e, [mix(e[0], hole[0], 0.5), mix(e[1], hole[1], 0.45), z], hole],
    { base: 220 },
  );
  const far = px(log.x1 + 10, ly + 4, z),
    exit = M.lane([far, ...line([far[0] + 40, far[1] + 5, z], [M.W + 70, far[1] + (n ? 14 : 30), 50], 80)], {
      base: 240,
    });
  const st = {
    parts: [],
    y0: sec.y - 120,
    y1: sec.b + 40,
    start: inn.path.p[0],
    end: exit.path.p.at(-1),
    enter: b => inn.take(b),
  };
  exit.next = M.pass(st);
  /* the log of what was sent */
  const mx = left - sw * 0.62 + (n ? 6 : 4),
    my = G.b - (n ? 24 : 34),
    cap = n ? 12 : 15,
    pit = px(mx, my, z),
    keep = M.lane([px(mx, yo, z), px(mx, yo + 60, z), px(mx, mix(yo, my, 0.5), z), pit], { base: 300, gain: 700 });
  keep.stop = keep.L;
  let flush = 0;
  const inside = [],
    ring = [0, 0, 0, 0];
  const send = b => {
    inside.push({ b, t: 0, mine: b.mine });
  };
  st.send = () => {
    const b = M.ball();
    b.guest = true;
    send(b);
  };
  inn.next = b => {
    send(b);
    return true;
  };
  st.after = dt => {
    for (const o of [...inside]) {
      o.t += dt;
      if (o.t < 0.35) continue;
      if (!o.done) {
        if (!lanes.every(l => l.room(R))) continue;
        o.done = true;
        for (const l of lanes) l.add(M.ball()).v = 160;
        if (keep.b.length < cap && !flush) keep.add(M.ball()).v = 200;
      }
      if (o.b.guest) {
        inside.splice(inside.indexOf(o), 1);
        continue;
      }
      if (exit.take(o.b)) {
        o.b.v = 180;
        inside.splice(inside.indexOf(o), 1);
      }
    }
    const full = keep.b.length >= cap && keep.b.at(-1).s > keep.L - cap * (2 * R + 1) - 2;
    if (full && !flush) flush = 1.6;
    if (flush) {
      flush = Math.max(0, flush - dt);
      if (flush < 0.6) {
        keep.stop = Infinity;
        keep.next = () => true;
      }
      if (!flush) {
        keep.stop = keep.L;
        keep.next = null;
        keep.b.length = 0;
      }
    }
    for (let i = 0; i < 4; i++) ring[i] = Math.max(0, ring[i] - dt * 1.5);
  };
  lanes.forEach((l, i) => {
    l.next = () => {
      ring[i] = 1;
      M.ding?.(i);
      return true;
    };
  });

  /* Parts */
  for (const l of lanes) M.rails(s, l, { post: 150 });
  M.rails(s, inn, { to: 0.985 });
  M.rails(s, exit);
  const h = cap * (2 * R + 1) + 4;
  for (const d of [-1, 1])
    s.rod([pit[0] + d * (R + 2.6), pit[1] - h, z], [pit[0] + d * (R + 2.6), pit[1] + R + 3, z], R * 0.2);
  s.rod([pit[0] - R - 6, pit[1] + R + 3, z], [pit[0] + R + 6, pit[1] + R + 3, z], R * 0.26);
  for (const y of [pit[1] - h * 0.86, pit[1] - 12])
    for (const d of [-1, 1]) s.rod([pit[0] + d * (R + 2.6), y, z], [pit[0] + d * (R + 2.6), y, 2], R * 0.17, 5);
  const p0 = px(log.x0, ly, z),
    p1 = px(log.x1, ly, z),
    L = p1[0] - p0[0];
  s.place([(p0[0] + p1[0]) / 2, p0[1], z], Y, Z, X)
    .paint(INK)
    .drum(log.r, L, 7, 44);
  for (let i = 0; i < 4; i++) {
    const q = lanes[i].path.p[0];
    s.place([q[0], q[1] - R * 0.4, z], X, Z, Y).drum(R * 1.5, R * 1.7, 1.5, 24);
  }
  s.m = null;
  st.parts.push(M.part(s));
  const bell = M.crowd(
    M.shape()
      .paint(WHITE)
      .place([0, 0, 0], X, Z, [0, -1, 0])
      .turn(
        [
          [R * 1.75, -R * 2.1],
          [R * 1.95, -R * 2.05],
          [R * 1.55, -R * 1.1],
          [R * 1.35, -R * 0.2],
          [R * 1.05, R * 0.5],
          [R * 0.45, R * 0.86],
          [0, R * 0.92],
        ],
        32,
      )
      .paint(INK)
      .place([0, -R * 1.1, 0])
      .ball(R * 0.32, 12, 8),
    4,
  );
  st.parts.push(bell);
  const arc = M.crowd(
    M.shape()
      .paint(INK)
      .bend(
        Array.from({ length: 11 }, (_, k) => {
          const a = mix(-0.62, 0.62, k / 10);
          return [Math.cos(a), Math.sin(a), 0];
        }),
        0.055,
        6,
      ),
    16,
  );
  st.parts.push(arc);
  const seat = lanes.map(l => l.path.p.at(-1));
  st.draw = () => {
    bell.clear();
    arc.clear();
    seat.forEach((p, i) => {
      const a = ring[i] ? Math.sin((1 - ring[i]) * 26) * 0.42 * ring[i] : 0,
        t = 1 - ring[i],
        y = p[1] - R * 0.4;
      bell.put(p[0] + R * 1.3 + Math.sin(a) * R * 2, y, z, 1, turnBy(Z, a));
      if (ring[i] > 0.35)
        for (const k of [2.9, 4])
          if (t * 1.6 > (k - 2.9) * 0.22) arc.put(p[0] + R * 1.3, y - R * 0.8, z, R * k, STILL);
    });
    M.print('Kafka', (p0[0] + p1[0]) / 2, p0[1] + 2, z + log.r + 1, log.r * 1.5, STILL, [1, 1, 1]);
  };
  const lb = M.wall.querySelector('#l-mongo');
  if (lb) {
    lb.style.left = (n ? mx + 26 : mx + 26) - G.x + 'px';
    lb.style.top = my - G.y - 8 + 'px';
  }
  return st;
}
