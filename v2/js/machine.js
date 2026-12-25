// The machine: measures the page, builds every station to fit it, and runs it.
import { Lane, Ball, Path, rails } from './track.js';
import { Shape } from './shape.js';
import { INK, rgb } from './paint.js';
import { stations } from './stations/index.js';

export class Machine {
  constructor(stage, wall) {
    this.stage = stage;
    this.wall = wall;
    this.time = 0;
    this.served = 0;
    this.list = [];
    this.state = { cache: 0, route: 0, mono: 0, shops: 0 };
    this.lanes = [];
    this.watch = null;
    this.said = {};
  }

  /* ---------- measuring ---------- */
  rect(el) {
    if (typeof el === 'string') el = this.wall.querySelector(el);
    const a = el.getBoundingClientRect(),
      o = this.origin;
    return {
      x: a.left - o.left,
      y: a.top - o.top,
      w: a.width,
      h: a.height,
      cx: a.left - o.left + a.width / 2,
      cy: a.top - o.top + a.height / 2,
      r: a.right - o.left,
      b: a.bottom - o.top,
    };
  }
  // The point at depth z that shows at (x, y) when the eye is level with eyeY.
  at(x, y, z, eyeY) {
    const w = 1 - z / this.D;
    return [this.W / 2 + (x - this.W / 2) * w, eyeY + (y - eyeY) * w, z];
  }
  eye(scroll) {
    return scroll + this.VH * 0.3;
  }

  build() {
    for (const s of this.list) for (const p of s.parts || []) p.drop();
    this.origin = this.wall.getBoundingClientRect();
    this.W = this.wall.clientWidth;
    this.H = this.wall.clientHeight;
    this.VH = innerHeight;
    this.D = 900 + this.W * 0.45;
    this.narrow = matchMedia('(max-width: 1099px)').matches;
    this.stacked = matchMedia('(max-width: 559px)').matches;
    this.R = this.W < 600 ? 8.5 : this.W < 1100 ? 10 : 11.5;
    this.lanes = [];
    this.time = 0;
    this.watch = null;
    this.bands = new Float32Array(48).fill(1);
    let i = 0;
    for (const s of this.wall.querySelectorAll('section')) {
      const r = this.rect(s);
      this.bands.set([...rgb(s.dataset.wall), r.b], i++ * 4);
    }
    for (; i < 12; i++) this.bands.set([1, 1, 1, 1e9], i * 4);
    this.list = [];
    for (const make of stations) {
      const s = make(this);
      s.i = this.list.length;
      this.list.push(s);
    }
    this.list.forEach((s, k) => {
      const n = this.list.slice(k + 1).find(n => n.enter);
      s.next = n || null;
      // Where the wire leaves the page and returns further down, marbles take a hidden way between.
      if (n && s.end && Math.abs(s.end[1] - n.start[1]) > 60) {
        const b = this.lane([s.end, s.end.map((v, i) => (v + n.start[i]) / 2 + (i ? 0 : 1)), n.start], {
          base: 420,
          gain: 260,
        });
        b.hidden = true;
        b.next = x => n.enter(x);
        s.next = { enter: x => b.take(x) };
      }
    });
    // Let it run in for a while, so every part of the page is already busy.
    for (let t = 0; t < 70; t += 1 / 30) this.step(1 / 30);
    this.served = 0;
    this.say('bowl', '0');
  }

  /* ---------- helpers for the stations ---------- */
  shape() {
    return new Shape().paint(INK);
  }
  part(shape, moving) {
    return this.stage.part(shape, moving);
  }
  crowd(shape, max) {
    return this.stage.crowd(shape, max);
  }
  print(...a) {
    this.stage.print(...a);
  }
  each(balls) {
    for (const b of balls) if (b) this.put(b);
  }
  say(name, text) {
    if (this.said[name] !== text) {
      this.said[name] = text;
      const e = this.wall.querySelector('#r-' + name);
      if (e) e.textContent = text;
    }
  }
  lane(points, opt = {}) {
    const l = new Lane(points instanceof Path ? points : new Path(points), opt);
    this.lanes.push(l);
    return l;
  }
  rails(shape, lane, opt = {}) {
    rails(shape, lane.path, { r: this.R, ...opt });
    return lane;
  }
  ball(r = this.R) {
    return new Ball(r);
  }
  paint(name, html) {
    const s = this.wall.querySelector(`[data-paint="${name}"]`);
    if (s) {
      const r = this.rect(s);
      s.setAttribute('viewBox', `0 0 ${r.w} ${r.h}`);
      s.innerHTML = html;
    }
  }
  pass(from) {
    return ball => (from.next ? from.next.enter(ball) : true);
  }

  /* ---------- running ---------- */
  step(dt) {
    this.time += dt;
    for (const s of this.list) s.before?.(dt);
    for (let i = this.lanes.length - 1; i >= 0; i--) this.lanes[i].step(dt);
    for (const s of this.list) s.after?.(dt);
  }
  draw(view, scale) {
    this.vy = this.eye(view.scroll);
    const M = this.stage.marbles,
      list = [],
      y0 = view.top - 260,
      y1 = view.top + view.H + 200;
    M.clear();
    const put = (this.put = (b, dx = 0, dy = 0) => {
      if (b.y > y0 && b.y < y1) M.put(b.x + dx, b.y + dy, b.z, b.r, b.q, b.mark, 1);
    });
    for (const l of this.lanes) if (!l.hidden) for (const b of l.b) put(b);
    for (const s of this.list)
      if (s.y1 > y0 && s.y0 < y1) {
        for (const p of s.parts) list.push(p);
        s.draw?.(put, list);
      }
    this.stage.frame(
      {
        W: this.W,
        top: view.top,
        H: view.H,
        vx: this.W / 2,
        vy: this.vy,
        D: this.D,
        scale,
        bands: this.bands,
        face: this.face,
        faceZ: this.faceZ,
      },
      list,
      M,
    );
  }
}
