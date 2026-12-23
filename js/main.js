// Connects the page to the stage: scroll position picks the scene, the
// switches change its state, and the text on top of it follows along.

import { Stage } from './stage.js';
import * as shapes from './shapes.js';

const $ = (selector, within = document) => within.querySelector(selector);
const $$ = (selector, within = document) => [...within.querySelectorAll(selector)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const follow = (dt, speed) => 1 - Math.exp(-dt * speed);

const root = document.documentElement;
const stacked = matchMedia('(max-aspect-ratio: 1/1)');     // same query as the stylesheet
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const PORTRAIT = 1, WORD = 7, ISLANDS = 8;

// How each scene is seen: camera angles, the space it needs in world units,
// the names in it, and a caption for its state before and after the change.
const SCENES = {
  1: { yaw: 0, pitch: 0 },
  2: {
    yaw: -.50, pitch: .40, size: [3.25, 2.0], lift: .10,
    names: [
      ['Apps', -1.46, .08, 0],
      ['Go services', -.54, -.47, .66],
      ['Redis and in-memory cache', .20, -.72, .62, 'after'],
      ['Database', 1.10, .60, 0],
    ],
    caption: ['Every request waits for the database.', 'About 20% less load reaches the database, and every request gets home about 45% sooner.'],
  },
  3: {
    yaw: -.34, pitch: .84, size: [3.75, 2.45], lift: .10,
    caption: ['The map fills in at the old speed.', 'The same map, filling in 5x faster.'],
  },
  4: {
    yaw: -.62, pitch: .45, size: [2.75, 2.75], lift: .02,
    names: [['Monolith', 0, .90, 0, 'before'], ['Services, calling each other over gRPC', 0, 1.13, 0, 'after']],
    caption: ['Everything queues at one door.', 'Each service takes its own requests.'],
  },
  5: {
    yaw: -.30, pitch: .18, size: [3.85, 2.1], shift: -.20, lift: .06,
    names: [
      ['Kafka', -.48, .40, 0], ['MongoDB, notification logs', -.48, -1.11, 0],
      ['Email', 1.60, .69, 0, 'wide'], ['SMS', 1.60, .23, 0, 'wide'], ['Push', 1.60, -.23, 0, 'wide'], ['In-app', 1.60, -.69, 0, 'wide'],
    ],
    caption: ['One event is written to Kafka once and leaves on every channel.'],
  },
  6: {
    yaw: .20, pitch: .50, size: [3.55, 2.1], lift: .02,
    caption: ['A shop sends one message, and some of the crowd visits.', 'The same crowd with 61% more visits.'],
  },
  7: { yaw: -.24, pitch: .08, size: [3.3, 1.9], caption: ['Pick a tool and the dots spell it.'] },
  8: { yaw: 0, pitch: -.16, size: [3.6, 1.6], caption: [''] },
};

const name = $('h1'), canvas = $('#stage'), captionBox = $('#caption'), labelBox = $('#labels');
const blocks = $$('[data-scene]').map(element => ({ element, scene: Number(element.dataset.scene) }));
const image = source => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = source;
});
const idle = () => new Promise(resolve => (window.requestIdleCallback ?? (f => setTimeout(f, 30)))(resolve, { timeout: 400 }));

let stage, labels = [];
let playing = true, frame = 0, last = 0;
let position = 0;                 // where we are between scenes, 1 is the portrait
let intro = 0, developed = 0;     // dots arriving, then the photograph appearing
let stutters = 0;                 // very slow frames seen while that happens
let load = 0, resting = 0;        // the sales map's own cycle
const want = new Float32Array(9); // state each scene is heading for
const pointer = { x: 0, y: 0, strength: 0, yaw: 0, pitch: 0, inside: false };

/* ---------- layout ---------- */

function place(scene) {
  const { width: W, height: H } = stage, s = SCENES[scene] ?? SCENES[1], tall = stacked.matches;
  if (scene <= PORTRAIT) {        // the portrait stands on the bottom edge
    const h = tall ? Math.min(H * .90, W * 1.18) : Math.min(H * .97, W * .60);
    const x = tall ? .5 : .725, bottom = H * (tall ? .995 : 1.005);
    return { x: x * 2 - 1, y: 1 - (bottom - h / 2) / H * 2, scale: h / 2.9, yaw: 0, pitch: 0 };
  }
  const [w, h] = s.size;
  let x = tall ? .5 : .695, y = tall ? .47 : .5, scale = tall ? Math.min(W * .95 / w, H * .74 / h) : Math.min(W * .585 / w, H * .80 / h);
  if (scene === ISLANDS && !tall) { x = .5; y = .63; scale = Math.min(W * .92 / w, H * .62 / h); }
  if (scene === WORD && tall) scale = W * .84 / w;
  x += (s.shift ?? 0) * scale / W; y += (s.lift ?? 0) * scale / H;
  return { x: x * 2 - 1, y: 1 - y * 2, scale, yaw: s.yaw, pitch: s.pitch };
}

function resize() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const pixels = width * height, dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.6e6 / pixels));
  stage.resize(width, height, Math.max(.75, dpr * quality.scale));
  if (!playing) settle();
}

/** Scroll position as a scene number: 2.4 is 40% of the way from scene 2 to 3. */
function scrolled() {
  const H = innerHeight, [enter, done] = stacked.matches ? [.85, .56] : [.82, .30];   // a heading sits a little below the top of its section
  let p = 1;
  for (const { element, scene } of blocks) {
    if (scene > 1) p += clamp((H * enter - element.getBoundingClientRect().top) / (H * (enter - done)));
  }
  return p;
}

/* ---------- text on the stage ---------- */

function makeLabels() {
  for (const [scene, { names = [] }] of Object.entries(SCENES)) for (const [text, x, y, z, when] of names) {
    const element = document.createElement('span');
    element.textContent = text;
    if (when === 'wide') element.className = 'wide';
    labelBox.append(element);
    labels.push({ element, scene: Number(scene), at: [x, y, z], when, shown: false, side: when === 'wide' });
  }
}

function moveLabels() {
  for (const label of labels) {
    const near = clamp(1 - Math.abs(position - label.scene) * 4), s = stage.state[label.scene];
    const alpha = near * (label.when === 'before' ? clamp(1 - s * 3) : label.when === 'after' ? clamp(s * 3 - 2) : 1);
    if (alpha < .01) {
      if (label.shown) { label.element.style.opacity = 0; label.shown = false; }
      continue;
    }
    const [x, y] = stage.project(...label.at);
    label.element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${label.side ? '0' : '-50%'}, -50%)`;
    label.element.style.opacity = alpha.toFixed(2);
    label.shown = true;
  }
}

let captionText = '';
function setCaption() {
  const scene = Math.round(clamp(position, 1, 8)), lines = SCENES[scene].caption ?? [];
  const text = lines[Math.min(lines.length - 1, want[scene] > .5 ? 1 : 0)] ?? '';
  if (text === captionText) return;
  captionText = text;
  captionBox.classList.add('swap');
  setTimeout(() => { captionBox.textContent = captionText; captionBox.classList.remove('swap'); }, 220);
}

/* ---------- switches, buttons and words ---------- */

const touched = new Set(), arrived = new Map();

function setState(scene, value) {
  want[scene] = value;
  const { element } = blocks.find(b => b.scene === scene);
  element.classList.toggle('after', value === 1);
  const input = $(`input[value="${value}"]`, element);
  if (input) input.checked = true;
  if (scene === 3) { resting = 0; load = 0; }
  if (stage) setCaption();
  if (stage && !playing) settle();
}

for (const input of $$('.switch input')) input.addEventListener('change', () => {
  const scene = Number(input.name.slice(1));
  touched.add(scene);
  setState(scene, Number(input.value));
});

for (const button of $$('.send')) button.addEventListener('click', () => { if (stage) stage.burst = 0; });

/** A scene opens on "before". Left alone, it shows "after" by itself, once. */
function introduce(dt) {
  const scene = Math.round(position);
  if (Math.abs(position - scene) > .06) return;
  const seconds = (arrived.get(scene) ?? 0) + dt;
  if (seconds >= 2.2 && (arrived.get(scene) ?? 0) < 2.2) {
    if ([2, 3, 4, 6].includes(scene) && !touched.has(scene)) setState(scene, 1);
    if (scene === 5) stage.burst = 0;
  }
  arrived.set(scene, seconds);
}

const words = new Map();
let word = 'Go';
function spell(next) {
  if (!stage || next === word) return;
  word = next;
  for (const b of $$('.tools button')) b.setAttribute('aria-pressed', String(b.dataset.word === next));
  if (!words.has(next)) words.set(next, shapes.word(stage.count, next));
  stage.swapWord(words.get(next));
  if (!playing) { stage.swap.mix = 1; settle(); }
}
for (const button of $$('.tools button')) {
  button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') spell(button.dataset.word); });
  button.addEventListener('focus', () => spell(button.dataset.word));
  button.addEventListener('click', () => spell(button.dataset.word));
}

/* ---------- drawing ---------- */

function camera(dt) {
  const from = Math.floor(clamp(position, 0, 8)), to = Math.min(8, from + 1), t = ease(clamp(position - from));
  const a = place(from), b = place(to);
  const sway = playing ? .05 * Math.sin(stage.time * .23) : 0, k = follow(dt, 4), solid = clamp(position - 1.15, 0, .3) / .3;
  pointer.yaw += ((pointer.inside ? pointer.x * .10 : 0) - pointer.yaw) * k;
  pointer.pitch += ((pointer.inside ? pointer.y * -.06 : 0) - pointer.pitch) * k;
  for (const key of ['x', 'y', 'scale', 'yaw', 'pitch']) stage.view[key] = mix(a[key], b[key], t);
  stage.view.yaw += (sway + pointer.yaw) * solid;
  stage.view.pitch += pointer.pitch * solid;
}

function advance(dt) {
  stage.time += dt;
  stage.burst += dt;
  for (let i = 2; i < 9; i++) stage.state[i] += (want[i] - stage.state[i]) * follow(dt, 2.6);
  const s = stage.state, clock = stage.clock;
  clock[2] += dt * .17 * mix(1, 1 / .55, s[2]);             // 45% less time per round trip
  clock[4] += dt * mix(.20, .42, s[4]);
  clock[5] += dt;
  clock[6] += dt;
  // The map loads, rests, and starts again. After the change it fills 5x faster.
  if (Math.abs(position - 3) < 1) {
    if (load < 1.16) load += dt / mix(6, 1.2, Math.round(want[3]));
    else if ((resting += dt) > 3) { resting = 0; load = 0; }
  }
  clock[3] = load;
  if (stage.swap) stage.swap.mix = Math.min(1, stage.swap.mix + dt / 1.1);
}

function draw() {
  stage.position = position;
  stage.dissolve = Math.max(1 - ease(developed), clamp((position - 1) * 2.3));
  stage.pointer = [pointer.x, pointer.y, pointer.strength, stacked.matches ? 60 : 105];
  stage.render();
  moveLabels();
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  const raw = (now - last) / 1000;
  last = now;
  const dt = clamp(raw || 0, 0, .05), goal = scrolled();
  // A throttled tab or a very slow machine should not keep anyone waiting for the portrait.
  if (developed < 1 && raw > .25 && ++stutters > 1) { intro = developed = 1; position = goal; }
  if (intro < 1) {                // the portrait gathers, unless the visitor is already on the way
    intro = Math.min(1, intro + dt / (goal > 1.05 ? .5 : 2.3));
    position = ease(intro);
  } else {
    position += (goal - position) * follow(dt, 6.5);
    if (Math.abs(goal - position) < .0008) position = goal;
    developed = Math.min(1, developed + dt / 1.5);
  }
  pointer.strength += ((pointer.inside ? 1 : 0) - pointer.strength) * follow(dt, 6);
  advance(dt);
  introduce(dt);
  camera(dt);
  setCaption();
  draw();
  root.classList.toggle('past-hero', name.getBoundingClientRect().bottom < 60);
  if (intro === 1) quality.watch(raw);
}

/** With motion off: one finished picture per scene, redrawn only when something changes. */
function settle() {
  position = Math.round(scrolled());
  intro = developed = 1;
  pointer.strength = 0;
  stage.state.set(want);
  stage.clock.set([0, 0, .3, 1.2, .4, .4, 1.5, 0, 0]);
  if (stage.swap) stage.swap.mix = 1;
  stage.burst = 99;
  camera(1);
  setCaption();
  draw();
  root.classList.toggle('past-hero', name.getBoundingClientRect().bottom < 60);
}

function setPlaying(on) {
  playing = on;
  root.classList.toggle('paused', !on);
  $('#motion').setAttribute('aria-label', on ? 'Pause motion' : 'Play motion');
  cancelAnimationFrame(frame);
  if (on) { last = performance.now(); frame = requestAnimationFrame(tick); } else settle();
}

/** Slower machines get fewer pixels, then no glow, then half the dots, then a still page. */
const quality = {
  scale: 1, step: 0, samples: [], probed: false,
  watch(seconds) {
    if (this.step > 4 || document.hidden || seconds > .5) return;
    this.samples.push(seconds);
    if (this.samples.length < 50) return;
    const typical = this.samples.sort((a, b) => a - b)[25];
    this.samples = [];
    if (typical < .024) { this.step = 9; return; }
    if (typical < .037) {
      // About 30 fps: either a slow GPU, or a phone saving power. If fewer
      // pixels do not help it is the second, so go back to the full picture.
      if (this.probed) { this.scale = 1; this.step = 9; } else { this.scale = .72; this.probed = true; }
      resize();
      return;
    }
    this.step++;
    if (this.step === 1) this.scale = .72;
    if (this.step === 2) stage.bloom = false;
    if (this.step === 3) { stage.skip = 2; stage.bound = null; }
    if (this.step === 4 && typical > .09) setPlaying(false);
    resize();
  },
};

/* ---------- start ---------- */

async function start() {
  const area = innerWidth * innerHeight, count = stacked.matches || area < 5e5 ? 17000 : 36000;
  stage = new Stage(canvas, count);
  const [photo, archipelago] = await Promise.all([
    image('img/portrait.webp'), image('img/indonesia.png'), document.fonts.load('800 40px "Science Gothic"'),
  ]);
  stage.setShape(0, shapes.rain(count));
  const face = shapes.portrait(count, photo);
  stage.setPortrait(face, photo);
  $('#hint').textContent = `The portrait is ${face.dots.toLocaleString('en')} dots. Scroll, and they go to work.`;
  makeLabels();
  resize();
  new ResizeObserver(resize).observe(canvas);

  const rest = [[2, shapes.cache], [3, shapes.map], [4, shapes.split], [5, shapes.fanout], [6, shapes.broadcast], [7, n => shapes.word(n, 'Go')], [8, n => shapes.islands(n, archipelago)]];
  const early = scrolled() > 1.05 || calm.matches;          // someone landed further down
  if (early) { for (const [i, make] of rest) stage.setShape(i, make(count)); intro = developed = 1; position = scrolled(); }

  root.classList.add('live');
  $('#motion').hidden = false;
  $('#motion').addEventListener('click', () => setPlaying(!playing));
  if (calm.matches) for (const scene of [2, 3, 4, 6]) setState(scene, 1);
  setPlaying(!calm.matches);
  addEventListener('scroll', () => { if (!playing) settle(); }, { passive: true });
  calm.addEventListener('change', () => setPlaying(!calm.matches));
  addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    pointer.x = event.clientX / stage.width * 2 - 1;
    pointer.y = 1 - event.clientY / stage.height * 2;
    pointer.inside = true;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { pointer.inside = false; });
  canvas.addEventListener('webglcontextlost', flat);

  if (!early) for (const [i, make] of rest) { await idle(); stage.setShape(i, make(count)); }
}

/** No WebGL: show the photograph and let the text carry the page. */
function flat(reason) {
  playing = false;
  cancelAnimationFrame(frame);
  root.classList.remove('live');
  root.classList.add('flat');
  $('#motion').hidden = true;
  for (const scene of [2, 3, 4, 6]) setState(scene, 1);
  stage = null;
  if (reason instanceof Error) console.info('Showing the page without its animated stage:', reason.message);
}

start().catch(flat);

// What it took to show this page to this visitor, measured rather than claimed.
addEventListener('load', () => setTimeout(() => {
  const [page] = performance.getEntriesByType('navigation'), files = performance.getEntriesByType('resource');
  if (!page) return;
  const size = [page, ...files].reduce((sum, f) => sum + (f.encodedBodySize || 0), 0);
  const seconds = (page.domContentLoadedEventEnd / 1000).toFixed(1);
  $('#telemetry').textContent = `This page took ${files.length + 1} requests, ${Math.round(size / 1024)} KB and ${seconds} s to reach you. The dots are plain WebGL, no framework.`;
}, 2500));
