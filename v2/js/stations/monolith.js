// BPJS: one block, then nine
import { line } from '../track.js';
import { clamp, mix, ease, turnBy, norm, cross, STILL } from '../vec.js';
import { INK, CYAN, YELLOW, rgb } from '../paint.js';
import { RATE, X, Y, Z } from './common.js';

export default function mono(M) {
  const G = M.rect('[data-rig=mono]'),
    sec = M.rect('#bpjs'),
    last = M.list.at(-1),
    eye = M.eye(G.cy - M.VH / 2),
    R = M.R,
    n = M.narrow,
    s = M.shape();
  const P = (u, v, z) => M.at(G.x + u * G.w, G.y + v * G.h, z, eye),
    S = Math.min(G.w * (n ? 0.6 : 0.47), G.h * 0.55),
    depth = S * 0.36,
    zc = 24 + depth / 2,
    C = P(n ? 0.46 : 0.4, n ? 0.55 : 0.55, zc);
  const unit = S / 3,
    small = S * 0.255,
    gap = S * 0.4,
    lip = [C[0] + R * 2, C[1] - S / 2 - R * 3.4, zc];
  const e = last.end,
    off = e[0] < 0;
  const ramp = M.lane(
    [
      ...(off ? [[M.W + 60, lip[1] - 62, zc]] : [e, [e[0] - 40, e[1] + 6, 54]]),
      ...line(
        [off ? M.W + 10 : e[0] - 96, off ? lip[1] - 56 : e[1] + 20, zc - 6],
        [lip[0] + 60, lip[1] - 12, zc],
        70,
      ),
      lip,
    ],
    { base: 210, gain: 520 },
  );
  ramp.stop = ramp.L;
  const y1 = C[1] + gap + small / 2 + R * 4.4,
    nx = M.rect('[data-rig=fan]'),
    xr = C[0] + gap + 24,
    end = n ? [M.W + 60, sec.b - 14, 50] : [Math.max(nx.x - 34, xr + 60), sec.b - 6, 56];
  const exit = M.lane(
    [
      [C[0] - gap - R * 4, y1 - 8, zc],
      ...line([C[0] - gap, y1 - 4, zc], [xr, y1 + 10, zc], 70),
      ...(n
        ? line([xr + 40, y1 + 16, 70], end, 60)
        : [[mix(xr, end[0], 0.55), y1 + 34, 74], [mix(xr, end[0], 0.86), mix(y1, end[1], 0.52), 62], end]),
    ],
    { base: 230 },
  );
  const st = { parts: [], y0: sec.y - 160, y1: sec.b + 40, start: ramp.path.p[0], end, enter: b => ramp.take(b) };
  exit.next = M.pass(st);
  const land = x => exit.path.near(p => Math.abs(p[0] - x));
  let wait = 0,
    col = 0,
    split = M.state.mono,
    busy = 0;
  const fly = [];
  const box = (c, r) => [
    C[0] + (c - 1) * mix(unit, gap, ease(split)),
    C[1] + (r - 1) * mix(unit, gap, ease(split)),
    zc,
  ];
  st.after = dt => {
    split = clamp(split + (M.state.mono ? 1 : -1) * dt * 1.25);
    const q = ramp.b.length,
      on = M.state.mono,
      every = on ? 0.34 : q < 9 && !ramp.b[0]?.mine ? 1e9 : RATE * clamp(1 - (q - 11) * 0.05, 0.6, 1.5);
    wait += dt;
    busy = Math.max(0, busy - dt * 2.6);
    const f = ramp.b[0];
    if (f && f.s >= ramp.L - 1 && wait > every && fly.length < (on ? 9 : 2)) {
      wait = 0;
      ramp.b.shift();
      busy = 1;
      let way;
      if (on) {
        // each request goes to its own service, which may call a neighbour
        const c = col++ % 3,
          d = clamp(c + (col % 2 ? 1 : -1), 0, 2),
          r = col % 3 === 0 ? 0 : 1;
        way = [
          [lip[0], lip[1], zc],
          [box(c, 0)[0], lip[1] - 8, zc],
          ...(r === 0 ? [box(c, 0), box(d, 0), box(d, 1)] : [box(c, 0), box(c, 1), box(d, 1)]),
          box(d, 2),
        ];
      } else
        way = [
          [lip[0], lip[1], zc],
          [C[0], lip[1] - 4, zc],
          [C[0], C[1], zc],
          [C[0], C[1] + S / 2, zc],
        ];
      fly.push({ b: f, way, i: 0, k: 0, hold: 0, v: on ? 560 : 420 });
    }
    for (const o of [...fly]) {
      const a = o.way[o.i],
        b = o.way[o.i + 1],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      o.k = Math.min(1, o.k + (o.v * dt) / l);
      [o.b.x, o.b.y, o.b.z] = a.map((v, m) => mix(v, b[m], o.k));
      o.b.roll(norm(cross([0, -1, 0], [b[0] - a[0] || 0.01, 0, 0])), (o.v * dt) / R);
      if (o.k >= 1) {
        if (o.i < o.way.length - 2) {
          o.i++;
          o.k = 0;
          continue;
        }
        if (!on && (o.hold += dt) < 0.32) continue;
        const S1 = land(o.b.x),
          t = {};
        exit.path.at(S1, t);
        o.fall = (o.fall || 0) + 1400 * dt;
        o.b.y += o.fall * dt;
        if (o.b.y >= t.y) {
          o.b.y = t.y;
          if (!exit.b.some(p => Math.abs(p.s - S1) < p.r + R + 1)) {
            fly.splice(fly.indexOf(o), 1);
            o.b.v = 90;
            exit.add(o.b, S1);
          }
        }
      }
    }
    M.say('mono', String(Math.max(0, ramp.b.filter(b => b.s > ramp.L - 24 * R).length)));
  };
  for (let i = 0; i < 11; i++) ramp.add(M.ball(), ramp.L - i * (2 * R + 1));

  /* Parts */
  M.rails(s, ramp, { to: 0.995 });
  M.rails(s, exit);
  st.parts.push(M.part(s));
  const block = M.crowd(M.shape().paint(INK).box(S, S, depth, 5), 1),
    cube = M.crowd(M.shape().paint(INK).box(unit, unit, depth, 4), 9),
    rod = M.crowd(M.shape().paint(INK).place([0, 0, 0], Y, Z, X).drum(1, 1, 0.2, 10), 48);
  st.parts.push(block, cube, rod);
  const cols = [CYAN, YELLOW, INK, YELLOW, INK, CYAN, INK, CYAN, YELLOW].map(rgb),
    down = turnBy(Z, Math.PI / 2);
  st.draw = () => {
    const t = ease(split);
    block.clear();
    cube.clear();
    rod.clear();
    if (split < 0.015) {
      const k = 1 + 0.012 * busy;
      block.put(C[0], C[1], zc, k, STILL);
      M.print('Kepesertaan', C[0], C[1], zc + (depth / 2) * k + 1.5, S * 0.17, STILL, [1, 1, 1]);
    } else {
      const k = mix(1, small / unit, t);
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++) {
          const p = box(c, r),
            i = r * 3 + c;
          cube.put(...p, k, STILL, cols[i], clamp(t * 1.6 - 0.3), 1, 1, mix(1, 1.05, t));
          for (const z of [-1, 1]) {
            // pairs of wire between neighbours: the calls
            if (c < 2)
              rod.put(
                (p[0] + box(c + 1, r)[0]) / 2,
                p[1] + R * 1.05,
                zc + z * R * 0.7,
                1,
                STILL,
                null,
                0,
                gap * t + 1,
                R * 0.2,
                R * 0.2,
              );
            if (r < 2)
              rod.put(
                p[0] - R * 1.1,
                (p[1] + box(c, r + 1)[1]) / 2,
                zc + z * R * 0.7,
                1,
                down,
                null,
                0,
                gap * t + 1,
                R * 0.2,
                R * 0.2,
              );
          }
        }
    }
    M.each(fly.map(o => o.b));
  };
  const q = S * 1.34,
    px = G.x + G.w * (n ? 0.46 : 0.4) - sec.x,
    py = G.y + G.h * 0.55 - sec.y;
  M.paint(
    'mono',
    `<rect x="${px - q / 2 - S * 0.16}" y="${py - q / 2 + S * 0.1}" width="${q}" height="${q}" fill="${YELLOW}"/>`,
  );
  return st;
}
