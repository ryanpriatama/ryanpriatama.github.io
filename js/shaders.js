// Every scene is the same set of dots. The vertex shader works out where a dot
// belongs in the scene we are leaving and in the one we are entering, then
// moves it between the two. Nothing is stored per frame, so the page can jump
// to any scroll position and be right straight away.

const COMMON = /* glsl */ `
// How early a cell of the portrait lets go: arms first, face last.
float cellDelay(vec2 uv) {
  float grain = fract(sin(dot(floor(uv * 733.), vec2(12.9898, 78.233))) * 43758.5453);
  return grain * .34 + (1. - uv.y) * .66;
}

// 0 = part of the photograph, 1 = a free dot.
float cellLoose(vec2 uv, float dissolve, float touch) {
  float d = clamp(dissolve * 1.7 - cellDelay(uv) * .7, 0., 1.);
  float ragged = uv.y + .022 * sin(uv.x * 11.) + .014 * sin(uv.x * 29. + 1.);
  float hem = smoothstep(.77, .985, ragged);        // the bottom edge is always coming apart
  return max(max(d, hem), touch);
}
`;

export const DOT_VERTEX = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec4 aP0;   // scene we leave: x, y, z, kind
layout(location = 1) in vec4 aQ0;   //                 four numbers that kind needs
layout(location = 2) in vec4 aP1;   // scene we enter
layout(location = 3) in vec4 aQ1;
layout(location = 4) in vec4 aInk;  // colour in the portrait, 0 to 1
layout(location = 5) in vec2 aUv;   // place in the portrait, 0 to 1

uniform int uFrom, uTo, uMoving;
uniform float uMix, uTime, uDpr, uBurst, uDissolve, uGain;
uniform vec4 uCam;          // yaw, pitch, distance, css px per world unit
uniform vec4 uView;         // offset in ndc, viewport in css px
uniform vec4 uPointer;      // ndc x, ndc y, strength, radius in css px
uniform float uState[9];    // 0 = before the change, 1 = after
uniform float uClock[9];    // each scene keeps its own time, so speed can change

out vec3 vColor;

${COMMON}

const float PI = 3.14159265;
struct Dot { vec3 pos; float size; float heat; float lum; };

vec3 rnd(uint n) {
  uvec3 v = uvec3(n, n * 7u + 17u, n * 13u + 91u);
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v) / 4294967295.;
}

// Colour is latency. Go blue is quick, orange is waiting.
vec3 heatColor(float h) {
  vec3 c = mix(vec3(.13, .50, .95), vec3(.62, .84, 1.), smoothstep(.0, .34, h));
  c = mix(c, vec3(1., .70, .34), smoothstep(.32, .62, h));
  return mix(c, vec3(1., .29, .07), smoothstep(.60, 1., h));
}

// A request is a short train of dots: bright at the head, fading along the tail.
float tailLum(float t) { return .04 + 1.5 * pow(1. - t, 2.6); }
float tailSize(float t) { return mix(.034, .012, pow(t, .55)); }

Dot fixedDot(vec4 P, vec4 Q) { return Dot(P.xyz, Q.z, Q.x, Q.y); }

Dot sRain(vec4 P, vec4 Q, vec3 r) {
  vec3 p = P.xyz;
  p.x = mod(p.x + uTime * Q.x + 3.6, 7.2) - 3.6;
  return Dot(p, Q.z, .1, Q.y);
}

// 2. Requests go app, service, database. With the cache on, a fifth turn round early.
Dot sCache(vec4 P, vec4 Q, vec3 r) {
  float s = uState[2];
  int k = int(P.w + .5);
  if (k == 2) {
    float hit = smoothstep(Q.w * 5., Q.w * 5. + .15, s * 1.15);
    float u = fract(Q.y - Q.z * .062 + uClock[2]);
    float end = mix(.73, .17, hit);
    float go = smoothstep(0., mix(.34, .43, s), u), back = smoothstep(.50, .92, u);
    float x = mix(-1.45, end, go - back);
    float turned = smoothstep(.42, .52, u);
    vec2 lane = (vec2(fract(P.z * 17.3), fract(P.z * 43.7)) - .5) * .11;
    float toService = smoothstep(-1.40, -.64, x), toStore = smoothstep(-.44, .70, x);
    float spread = fract(P.z * 91.3) - .5;
    float z = mix(P.y, Q.x * (1. - .72 * toStore) + lane.y + spread * .30 * toStore, toService);
    float y = mix(P.x, -.25 + lane.x, toService);
    y += turned * .30 * sin(PI * clamp((x + 1.45) / (end + 1.45), 0., 1.)) + toStore * (P.z - .42) * .62;
    float wait = smoothstep(.30, .38, u) * (1. - smoothstep(.50, .56, u));
    y += wait * (1. - s) * .035 * sin(uTime * 9. + P.z * 90.);
    float gone = 1. - (1. - smoothstep(.93, .99, u)) * smoothstep(0., .03, u);
    return Dot(vec3(x, y, z), tailSize(Q.z), mix(1., .03, s) + (P.z - .5) * .12, tailLum(Q.z) * (1. - gone) * (1. - wait * .72));
  }
  if (k == 3) {               // the cache itself stands up when it is switched on
    float up = smoothstep(P.y * .35 + .2, P.y * .35 + .55, s);
    vec3 p = vec3(P.x, mix(-.62, P.y, up), P.z);
    float shimmer = .75 + .25 * sin(uTime * 2.4 + P.z * 9. + P.y * 7.);
    return Dot(p, Q.z, .02, Q.y * up * shimmer);
  }
  if (k == 4) {               // database: the lit rows are its load
    float level = mix(1.02, .80, s);
    float lit = 1. - smoothstep(level - .015, level + .015, Q.w);
    float busy = .8 + .2 * sin(uTime * 7. + Q.w * 30. + r.x * 5.);
    return Dot(P.xyz, Q.z, mix(1., .64, s), Q.y * mix(.09, 1., lit) * mix(busy, .9, s));
  }
  return fixedDot(P, Q);
}

// 3. A sales map that loads tile by tile. The clock runs five times faster after.
Dot sMap(vec4 P, vec4 Q, vec3 r) {
  float s = uState[3], load = uClock[3];
  int k = int(P.w + .5);
  float on = smoothstep(Q.x, Q.x + .012, load);
  float fresh = on * (1. - smoothstep(Q.x, Q.x + .15, load));
  vec3 p = P.xyz;
  float heat = mix(.95, .04, s), lum = Q.y, size = Q.z;
  if (k == 3) { p.y *= on; heat = mix(1., .30, s); lum *= on; }
  else if (k == 4) {
    float along = fract(Q.w * 3. - uTime * .22);
    lum *= on * (.35 + 2.4 * pow(along, 9.));
    heat = mix(.8, .22, s);
    size *= 1. + pow(along, 9.) * .6;
  } else lum *= mix(.13, 1., on);
  p.y += fresh * .07;
  return Dot(p, size, heat, lum * (1. + fresh * 1.8));
}

vec3 serviceAt(float id, float gap) {
  vec3 g = vec3(mod(id, 3.), mod(floor(id / 3.), 3.), floor(id / 9.)) - 1.;
  return g * mix(.372, .66, gap);
}

// 4. One block of 27 modules, then 27 services with calls between them.
Dot sSplit(vec4 P, vec4 Q, vec3 r) {
  float s = uState[4];
  int k = int(P.w + .5);
  if (k == 2) {
    float mine = fract(sin(Q.x * 91.7) * 437.5);
    float e = smoothstep(0., 1., clamp(s * 1.6 - mine * .6, 0., 1.));
    vec3 c = serviceAt(Q.x, e);
    c.y += e * .022 * sin(uTime * 1.3 + Q.x * 2.4);
    float strain = .86 + .16 * sin(uTime * 2.2 + dot(c + P.xyz, vec3(5., 7., 4.)));
    return Dot(c + P.xyz * mix(1., .80, e), Q.z, mix(strain, .05 + mine * .12, e), Q.y * mix(.80, .90, e));
  }
  if (k == 3) {
    float u = fract(P.z - Q.z * .10 + uClock[4] * (.8 + .4 * Q.w));
    float e = smoothstep(0., 1., clamp(s * 1.8 - Q.w * .8, 0., 1.));
    // before: everything queues at one door
    float q = 1. - u;
    vec3 door = vec3(-.62 - q * q * 1.45, P.x * (1. + q * 5.) - .1, P.y * (1. + q * 5.));
    door.y += .012 * sin(uTime * 8. + Q.w * 60.);
    // after: neighbours call each other directly
    vec3 a = serviceAt(Q.x, e), b = serviceAt(Q.y, e);
    vec3 call = mix(a, b, smoothstep(.0, 1., u)) + vec3(P.x, P.y, P.x) * .35;
    float ends = smoothstep(0., .1, u) * (1. - smoothstep(.9, 1., u));
    return Dot(mix(door, call, e), tailSize(Q.z) * mix(1., .9, e), mix(1., .0, e),
               tailLum(Q.z) * mix(smoothstep(0., .25, u) * .8, ends * 1.25, e));
  }
  return fixedDot(P, Q);
}

// 5. One event goes into the log and comes out on four channels.
float burstAt(float path) { float d = (path - uBurst * .80) * 9.; return exp(-d * d); }
Dot sFanout(vec4 P, vec4 Q, vec3 r) {
  float t = uClock[5];
  int k = int(P.w + .5);
  if (k == 2) {               // log cells, always moving on
    float L = 1.2;
    float x = mod(Q.x + t * .30, L);
    float edge = smoothstep(0., .10, x) * (1. - smoothstep(L - .10, L, x));
    float glow = burstAt(.36 + x / L * .34);
    return Dot(vec3(-1.08 + x + P.x, P.y, P.z), Q.z, .10 + glow * .28, Q.y * edge * (1. + glow * 1.8));
  }
  if (k == 3) {               // events coming in
    float u = fract(Q.x - Q.y * .20 + t * .40);
    float glow = burstAt(u * .36);
    return Dot(vec3(mix(-2.25, -1.02, u), mix(P.y * 2.4, P.y, u) + P.x, P.z), tailSize(Q.y) * .8, .05 + glow * .30,
               tailLum(Q.y) * smoothstep(0., .25, u) * (.8 + glow * 1.4));
  }
  if (k == 4) {               // and going out, one cable per channel
    float u = fract(Q.x - Q.y * .13 + t * .34);
    float bend = smoothstep(.04, .80, u);
    float glow = burstAt(.70 + u * .5);
    float open = .45 + .75 * sin(PI * u);
    vec3 p = vec3(mix(.14, 1.12, u), mix(Q.w, (1.5 - Q.z) * .46, bend) + P.y * open, P.z * open);
    return Dot(p, tailSize(Q.y) * .74 * (1. + glow * .3), .02 + glow * .32,
               tailLum(Q.y) * .74 * smoothstep(0., .06, u) * (1. - smoothstep(.93, 1., u)) * (1. + glow * 1.4));
  }
  if (k == 5) {               // channel icons light up when it arrives
    float glow = burstAt(1.24) + burstAt(1.34);
    return Dot(P.xyz, Q.z * (1. + glow * .25), .12 + min(glow, 1.) * .24, Q.y * (1. + glow * 1.3));
  }
  if (k == 6) {               // delivery logs
    float u = fract(Q.x - Q.y * .16 + t * .22);
    vec3 p = vec3(-.48 + P.x, mix(-.26, -.70, u), P.z);
    return Dot(p, tailSize(Q.y) * .62, .50, tailLum(Q.y) * .6 * smoothstep(0., .1, u) * (1. - smoothstep(.9, 1., u)));
  }
  return fixedDot(P, Q);
}

// 6. One shop broadcasts, the crowd lights up, and visits come back.
Dot sBroadcast(vec4 P, vec4 Q, vec3 r) {
  float s = uState[6], t = uClock[6];
  int k = int(P.w + .5);
  if (k == 2) {
    float sum = 0.;
    for (int i = 0; i < 2; i++) {
      float w = fract(t * .20 + float(i) * .5) * 2.1;
      float d = (Q.x - w) * 8.;
      sum += exp(-d * d) * (1. - w / 2.3);
    }
    float bd = (Q.x - uBurst * 1.1) * 7.;
    sum = min(1.25, sum + exp(-bd * bd) * (1. - smoothstep(1.2, 2.1, uBurst * 1.1)));
    float after = .5 + .5 * smoothstep(.25, 1.6, Q.x);
    vec3 p = P.xyz;
    p.y += sum * .15;
    return Dot(p, Q.z * (1. + sum * .55), mix(.80, .06, s) + sum * .10, Q.y * after * (.32 + sum * mix(1.5, .95, s)));
  }
  if (k == 3) {
    float on = 1. - smoothstep(mix(.62, 1.01, s) - .02, mix(.62, 1.01, s) + .02, Q.z);
    float u = fract(Q.x - Q.y * .085 + t * .34 * (.8 + .4 * Q.w));
    float e = u * u * (3. - 2. * u);
    vec3 p = mix(P.xyz, vec3(0., .16, 0.), e);
    p.y += sin(PI * e) * .30 * length(P.xz);
    return Dot(p, tailSize(Q.y) * .85, mix(.72, .22, s), tailLum(Q.y) * on * mix(1., .8, s) * smoothstep(0., .12, u) * (1. - smoothstep(.66, .92, u)));
  }
  return fixedDot(P, Q);
}

// 7. Dots spell the tool you point at.
Dot sWord(vec4 P, vec4 Q, vec3 r) {
  vec3 p = P.xyz;
  float sweep = pow(.5 + .5 * sin(p.x * 1.7 - uTime * 1.1), 6.);
  if (P.w > .5) {
    p.x += .05 * sin(uTime * .5 + r.x * 30.); p.y += .05 * cos(uTime * .4 + r.y * 30.);
    return Dot(p, Q.z, .1, Q.y);
  }
  p.z += .05 * sin(p.x * 2.6 + uTime * .9) + .02 * sin(p.y * 7. - uTime);
  return Dot(p, Q.z, .10 + .22 * sweep, Q.y * (.85 + .75 * sweep));
}

// 8. Indonesia, with calls going out to everywhere else.
Dot sIslands(vec4 P, vec4 Q, vec3 r) {
  int k = int(P.w + .5);
  if (k == 2) {
    float sweep = pow(.5 + .5 * sin(P.x * 1.6 - uTime * .8), 5.);
    return Dot(P.xyz, Q.z, .10 + .2 * sweep, Q.y * (.75 + .8 * sweep));
  }
  if (k == 4) {
    float u = fract(Q.x - Q.y * .15 + uTime * .11);
    vec3 a = vec3(P.x, P.y, 0.), b = vec3(P.z, Q.z, .5);
    vec3 p = mix(a, b, u);
    p.z += sin(PI * u) * Q.w; p.y += sin(PI * u) * Q.w * .35;
    return Dot(p, tailSize(Q.y) * .55, .10 + .24 * u, tailLum(Q.y) * .62 * smoothstep(0., .1, u) * (1. - smoothstep(.62, .95, u)));
  }
  return fixedDot(P, Q);
}

Dot sceneDot(int id, vec4 P, vec4 Q, vec3 r) {
  if (P.w > 8.5) return Dot(P.xyz, .01, 0., 0.);
  if (id == 1) return fixedDot(P, Q);
  if (id == 2) return sCache(P, Q, r);
  if (id == 3) return sMap(P, Q, r);
  if (id == 4) return sSplit(P, Q, r);
  if (id == 5) return sFanout(P, Q, r);
  if (id == 6) return sBroadcast(P, Q, r);
  if (id == 7) return sWord(P, Q, r);
  if (id == 8) return sIslands(P, Q, r);
  return sRain(P, Q, r);
}

void main() {
  vec3 r = rnd(uint(gl_VertexID));
  Dot a = sceneDot(uFrom, aP0, aQ0, r);
  Dot b = a;
  float e = 0.;
  if (uMoving == 1) {
    b = sceneDot(uTo, aP1, aQ1, r);
    if (uFrom == 1) e = clamp(uMix * 1.85 - .28 - cellDelay(aUv) * .57, 0., 1.);
    else if (uTo == 1) e = clamp(uMix * 1.6 - cellDelay(aUv) * .6, 0., 1.);
    else e = clamp(uMix * 1.7 - (r.x * .3 + .7 * clamp(.5 + a.pos.x * .3, 0., 1.)) * .7, 0., 1.);
    e = e * e * e * (e * (e * 6. - 15.) + 10.);
  }

  vec3 pos = mix(a.pos, b.pos, e);
  float air = sin(PI * e);
  pos += air * .22 * vec3(sin(a.pos.y * 2.3 + r.x * 6.3 + uTime * .7),
                          cos(a.pos.x * 1.9 + r.y * 6.3 + uTime * .5),
                          sin(a.pos.x * 2.7 + r.z * 6.3));
  float size = mix(a.size, b.size, e);

  // camera: yaw, then pitch, then perspective
  float cy = cos(uCam.x), sy = sin(uCam.x), cp = cos(uCam.y), sp = sin(uCam.y);
  vec3 q = vec3(cy * pos.x + sy * pos.z, pos.y, cy * pos.z - sy * pos.x);
  q = vec3(q.x, cp * q.y - sp * q.z, sp * q.y + cp * q.z);
  float w = max(.4, uCam.z - q.z);
  vec2 ndc = q.xy * uCam.z / w * uCam.w * 2. / uView.zw + uView.xy;

  // the pointer pushes dots aside
  vec2 away = (ndc - uPointer.xy) * uView.zw * .5;
  float reach = length(away) / uPointer.w;
  float push = uPointer.z * exp(-reach * reach * 2.2);

  // portrait dots carry the photograph's colour, and only show where it has let go
  float face = (uFrom == 1 ? 1. - e : 0.) + (uTo == 1 && uFrom != uTo ? e : 0.);
  vec3 ink = vec3(0.);
  if (face > 0.) ink = aInk.rgb * aInk.a * smoothstep(.46, .60, cellLoose(aUv, uDissolve, push * .44));
  vec3 ca = uFrom == 1 ? ink : heatColor(clamp(a.heat, 0., 1.)) * a.lum;
  vec3 cb = uTo == 1 ? ink : heatColor(clamp(b.heat, 0., 1.)) * b.lum;
  vec3 color = mix(ca, cb, e);
  ndc += normalize(away + 1e-4) * push * mix(24., 0., face) * 2. / uView.zw;

  color *= uGain * mix(.62, 1.12, smoothstep(uCam.z + 1.7, uCam.z - 1.3, w));   // far dots are dimmer
  float px = size * uCam.w * uCam.z / w * uDpr;
  float floorPx = 1.35;
  if (px < floorPx) { color *= (px * px) / (floorPx * floorPx); px = floorPx; }
  gl_PointSize = min(px, 60.);
  gl_Position = max(color.r, max(color.g, color.b)) < .004 ? vec4(2., 2., 2., 1.) : vec4(ndc, 0., 1.);
  vColor = color;
}
`;

export const DOT_FRAGMENT = /* glsl */ `#version 300 es
precision mediump float;
in vec3 vColor;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2. - 1.;
  float d = dot(p, p);
  if (d > 1.) discard;
  color = vec4(vColor * smoothstep(1., .45, d), 1.);
}
`;

// The photograph, cut into the same cells the dots came from. A cell shrinks
// from full coverage to a dot, and at that size the real dot takes over.
export const PHOTO_VERTEX = /* glsl */ `#version 300 es
precision highp float;
uniform vec4 uCam, uView;
uniform vec2 uHalf;
out vec2 vUv;
out vec2 vNdc;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vUv = vec2(c.x, 1. - c.y);
  vec3 pos = vec3((c * 2. - 1.) * uHalf, 0.);
  float cy = cos(uCam.x), sy = sin(uCam.x), cp = cos(uCam.y), sp = sin(uCam.y);
  vec3 q = vec3(cy * pos.x, pos.y, -sy * pos.x);
  q = vec3(q.x, cp * q.y - sp * q.z, sp * q.y + cp * q.z);
  float w = uCam.z - q.z;
  vNdc = q.xy * uCam.z / w * uCam.w * 2. / uView.zw + uView.xy;
  gl_Position = vec4(vNdc * w, 0., w);
  vNdc = gl_Position.xy / w;
}
`;

export const PHOTO_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPhoto;
uniform vec2 uCells;
uniform vec4 uPointer, uView;
uniform float uDissolve, uGain;
in vec2 vUv;
in vec2 vNdc;
out vec4 color;
${COMMON}
void main() {
  vec2 g = vUv * uCells;
  vec2 cell = vec2(g.x + g.y, g.x - g.y);           // the screen is turned 45 degrees, as in print
  vec2 m = floor(cell) + .5;
  vec2 mid = vec2(m.x + m.y, m.x - m.y) * .5 / uCells;
  float reach = length((vNdc - uPointer.xy) * uView.zw * .5) / uPointer.w;
  float loose = cellLoose(mid, uDissolve, uPointer.z * exp(-reach * reach * 2.2) * .44);   // a touch only ever opens the halftone
  float radius = mix(.78, .36, smoothstep(0., .48, loose));
  float d = length(fract(cell) - .5);
  float aa = max(fwidth(cell.x), .001);
  float keep = loose < .004 ? 1. : 1. - smoothstep(radius - aa, radius + aa * .5, d);
  keep *= 1. - smoothstep(.46, .60, loose);
  if (keep < .003) discard;
  // shrinking cells get brighter, so the picture keeps its tone on the way to dots
  color = vec4(texture(uPhoto, vUv).rgb * keep * uGain * mix(1., 1.3, smoothstep(.06, .48, loose)), 1.);
}
`;

export const QUAD_VERTEX = /* glsl */ `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 c = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = c;
  gl_Position = vec4(c * 2. - 1., 0., 1.);
}
`;

export const BLUR_FRAGMENT = /* glsl */ `#version 300 es
precision mediump float;
uniform sampler2D uSource;
uniform vec2 uStep;
in vec2 vUv;
out vec4 color;
void main() {
  vec3 c = texture(uSource, vUv).rgb * .227027;
  c += (texture(uSource, vUv + uStep * 1.384615).rgb + texture(uSource, vUv - uStep * 1.384615).rgb) * .316216;
  c += (texture(uSource, vUv + uStep * 3.230769).rgb + texture(uSource, vUv - uStep * 3.230769).rgb) * .070270;
  color = vec4(c, 1.);
}
`;

export const FINISH_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uDots, uNear, uFar;
uniform float uBloom;
in vec2 vUv;
out vec4 color;
void main() {
  vec3 c = texture(uDots, vUv).rgb + (texture(uNear, vUv).rgb * .55 + texture(uFar, vUv).rgb * .75) * uBloom;
  float peak = max(c.r, max(c.g, c.b));
  c = mix(c, vec3(peak), smoothstep(.9, 3.2, peak) * .55);  // bright light loses its colour
  c = c / (1. + max(vec3(0.), c - .55) * .62);              // soft shoulder, so dense areas glow instead of clipping
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  color = vec4(c + (n - .5) / 255., 1.);
}
`;
