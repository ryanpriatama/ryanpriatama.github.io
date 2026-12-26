import { openStage } from './gl.js';
import { Machine } from './machine.js';

const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)],
  root = document.documentElement;
const wall = $('#wall'),
  canvas = $('#stage'),
  calm = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- the page itself ---------- */
const bar = () => root.classList.toggle('past-hero', scrollY > innerHeight * 0.6);
addEventListener('scroll', bar, { passive: true });
bar();

$('#copy').addEventListener('click', async e => {
  const b = e.currentTarget,
    a = $('.mail a');
  try {
    await navigator.clipboard.writeText(a.textContent);
    b.textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren(a);
    b.textContent = 'Selected';
  }
  setTimeout(() => {
    b.textContent = 'Copy';
  }, 2000);
});

addEventListener('load', () =>
  setTimeout(() => {
    const nav = performance.getEntriesByType('navigation')[0],
      all = [nav, ...performance.getEntriesByType('resource')].filter(Boolean);
    const kb = all.reduce((n, r) => n + (r.encodedBodySize || r.transferSize || 0), 0) / 1024,
      s = nav ? nav.loadEventEnd / 1000 : 0;
    $('#telemetry').textContent =
      (kb > 40 && s > 0
        ? `This page took ${all.length} requests, ${Math.round(kb)} KB and ${s.toFixed(1)} s to reach you. `
        : '') + (stage ? 'The marbles are plain WebGL, no framework.' : '');
  }, 400),
);

/* ---------- the machine ---------- */
let M = null,
  stage = null,
  paused = calm.matches,
  dirty = true,
  speed = 1,
  scale = 0,
  rider = null;

// Everything that is printed on a part.
const PRINTED = 'Database Kepesertaan Kafka Go gRPC Redis MongoDB ScyllaDB Cassandra Grafana Jaeger'.split(' ');

async function start() {
  try {
    stage = openStage(canvas);
  } catch (e) {
    console.error(e);
  }
  if (!stage) {
    root.classList.add('flat');
    return;
  }
  const face = $('#portrait');
  await Promise.all([
    document.fonts.load('900 60px Gabarito').catch(() => {}),
    document.fonts.ready,
    face.decode?.().catch(() => {}),
  ]);
  stage.letter(PRINTED, '800 103px Gabarito');
  stage.outline(face);
  root.classList.add('live'); // rigs take their place before anything is measured
  M = window.M = new Machine(stage, wall);
  M.arrived = arrived;
  try {
    M.build();
  } catch (e) {
    // The page is complete without the machine, so carry on as a plain one.
    console.error(e);
    M = null;
    root.classList.replace('live', 'flat');
    return;
  }
  $('#motion').hidden = false;
  $('#ride').hidden = calm.matches;
  let last = 0,
    slow = 0,
    seen = -60,
    before = 0,
    sharp = 0; // the first second is start-up, not speed
  scale = Math.min(devicePixelRatio || 1, 2);
  const frame = now => {
    const gap = last ? now - last : 16,
      dt = Math.min(0.05, gap / 1000);
    last = now;
    if (!paused) {
      const n = speed > 1.2 ? 3 : 2;
      for (let k = 0; k < n; k++) M.step((dt * speed) / n);
    }
    if (rider) follow(dt, now);
    if (!paused || dirty) {
      paint();
      dirty = false;
    }
    // A device that cannot keep up gets fewer pixels, not fewer marbles. If that does not help
    // (a screen capped at 30 frames, say), the pixels come back.
    if (!paused && gap < 200 && sharp >= 0) {
      if (seen >= 0) slow += gap;
      if (++seen === 45) {
        const ms = slow / seen;
        slow = seen = 0;
        if (before && ms > before * 0.9) {
          scale = sharp;
          sharp = -1;
        } else if (ms > 23 && scale > 0.8) {
          sharp = scale;
          before = ms;
          scale = Math.max(0.8, scale * 0.8);
        } else before = 0;
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function paint() {
  const pad = Math.round(M.VH * 0.16),
    H = Math.max(M.VH, innerHeight) + pad * 2,
    top = Math.round(scrollY - pad);
  canvas.style.height = H + 'px';
  canvas.style.transform = `translate3d(0,${top}px,0)`;
  M.draw({ top, H, scroll: scrollY }, Math.min(scale, Math.sqrt(9e6 / (M.W * H))));
}
addEventListener(
  'scroll',
  () => {
    dirty = true;
  },
  { passive: true },
);

let size = '',
  later = 0;
new ResizeObserver(() => {
  const now = wall.clientWidth + 'x' + wall.clientHeight;
  if (now === size) return;
  size = now;
  if (!M) return;
  clearTimeout(later);
  later = setTimeout(() => {
    if (rider) stop();
    M.build();
    dirty = true;
  }, 160);
}).observe(wall);
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  root.classList.remove('live');
  M = null;
});
canvas.addEventListener('webglcontextrestored', () => location.reload());

/* ---------- switches: yours to throw; each throws itself once if you just watch ---------- */
const touched = new Set();
const set = (name, v) => {
  const i = $(`[name="s-${name}"][value="${v}"]`);
  i.checked = true;
  if (M) {
    M.state[name] = v;
    if (paused) for (let k = 0; k < 900; k++) M.step(1 / 30);
  }
  dirty = true;
};
for (const i of $$('.switch input'))
  i.addEventListener('change', () => {
    const n = i.name.slice(2);
    touched.add(n);
    set(n, +i.value);
  });
if (calm.matches) for (const n of ['cache', 'route', 'mono', 'shops']) touched.add(n);
const waiting = new Map(),
  watcher = new IntersectionObserver(
    list => {
      for (const e of list) {
        const n = e.target.dataset.rig;
        if (e.isIntersecting && !touched.has(n) && !waiting.has(n))
          waiting.set(
            n,
            setTimeout(() => {
              if (!touched.has(n) && !paused) {
                touched.add(n);
                set(n, 1);
              }
            }, 4200),
          );
        else if (!e.isIntersecting && waiting.has(n)) {
          clearTimeout(waiting.get(n));
          waiting.delete(n);
        }
      }
    },
    { threshold: 0.6 },
  );
for (const r of $$('.bed')) if (['cache', 'route', 'mono', 'shops'].includes(r.dataset.rig)) watcher.observe(r);

$('#send').addEventListener('click', () => {
  M?.list.find(s => s.send)?.send();
});

$('#motion').addEventListener('click', () => {
  paused = !paused;
  root.classList.toggle('paused', paused);
  $('#motion').setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion');
  if (paused && rider) stop();
});
root.classList.toggle('paused', paused);
if (paused) $('#motion').setAttribute('aria-label', 'Play motion');

/* ---------- the mobile answers to the list, and the list to the mobile ---------- */
const tools = $$('[data-tool]');
let over = -1;
const pick = (i, kick) => {
  if (i === over) return;
  over = i;
  tools.forEach((t, k) => t.classList.toggle('on', k === i));
  if (i >= 0 && kick) M?.list.find(s => s.kick)?.kick(i, 0.9);
};
tools.forEach((t, i) => {
  t.addEventListener('pointerenter', () => pick(i, true));
  t.addEventListener('pointerleave', () => pick(-1));
});
for (const type of ['pointermove', 'pointerdown'])
  $('[data-rig=mobile]').addEventListener(type, e => {
    const o = wall.getBoundingClientRect();
    pick(M?.list.find(s => s.hit)?.hit(e.clientX - o.left, e.clientY - o.top) ?? -1, true);
  });
$('[data-rig=mobile]').addEventListener('pointerleave', () => pick(-1));

/* ---------- follow a marble: the dot of the i falls, and the page falls with it ---------- */
const tag = $('#tag'),
  note = $('#note');
let leaving = 0;
const keepNote = () => {
  clearTimeout(leaving);
  note.classList.remove('leaving');
};
const dropNote = () => {
  keepNote();
  note.hidden = true;
};
// Once you have arrived the note leaves by itself, but never from under the pointer or the keyboard.
const leaveIn = ms => {
  keepNote();
  leaving = setTimeout(() => {
    if (note.matches(':hover, :focus-within')) return leaveIn(2000);
    note.classList.add('leaving');
    leaving = setTimeout(dropNote, 400);
  }, ms);
};
$('#ride').addEventListener('click', () => {
  if (!M || rider) return;
  if (paused) $('#motion').click();
  rider = { ball: M.list[0].release(), t: 0, y: scrollY };
  root.classList.add('riding');
  keepNote();
  note.hidden = false;
  tag.hidden = false;
  $('#note-end').textContent = 'Stop';
  $('#note-text').textContent = 'Following your request';
  for (const n of ['cache', 'route', 'mono', 'shops'])
    if (!touched.has(n)) {
      touched.add(n);
      set(n, 1);
    }
});
function follow(dt) {
  const b = rider.ball,
    w = 1 - b.z / M.D,
    x = M.W / 2 + (b.x - M.W / 2) / w,
    y = M.vy + (b.y - M.vy) / w;
  const table = M.list[1],
    pace = b.y > table.y0 && b.y < table.y1 ? 2.5 : 1.35; // hurry along the table, linger at the projects
  speed += (pace - speed) * Math.min(1, dt * 3);
  rider.t += dt;
  tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  tag.classList.toggle('left', x > M.W * 0.6);
  const t = rider.t.toFixed(1) + ' s';
  $('#tag-time').textContent = t;
  $('#note-time').textContent = t;
  const goal = Math.max(0, Math.min(root.scrollHeight - innerHeight, b.y - innerHeight * 0.46));
  rider.y += (goal - rider.y) * Math.min(1, dt * (rider.t < 1.2 ? 1.6 : 4.5));
  scrollTo({ top: rider.y, behavior: 'instant' });
}
function arrived() {
  if (!rider) return;
  const t = rider.t.toFixed(1);
  $('#note-text').textContent = 'Your request arrived in';
  $('#note-time').textContent = t + ' s';
  $('#note-end').textContent = 'Close';
  stop(true);
  leaveIn(7000);
}
function stop(keep) {
  rider = null;
  speed = 1;
  root.classList.remove('riding');
  tag.hidden = true;
  if (!keep) dropNote();
}
$('#note-end').addEventListener('click', () => {
  if (rider) stop();
  dropNote();
});
for (const type of ['wheel', 'touchmove'])
  addEventListener(
    type,
    () => {
      if (rider) stop();
    },
    { passive: true },
  );
addEventListener('keydown', e => {
  if (
    rider &&
    ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Escape'].includes(e.key) &&
    !e.target.closest?.('button')
  )
    stop();
});

start();
