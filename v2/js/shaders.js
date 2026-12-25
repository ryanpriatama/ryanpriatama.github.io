// Page pixels everywhere: x to the right, y down, z out of the wall.

export const LAMP = [0.46, 0.74]; // how far a shadow slides (right, down) for each pixel of height

const project = `
uniform vec4 uCam;                    // vanishing point x, y; viewing distance; wall width
uniform vec4 uView;                   // top edge and height of the canvas on the page; depth range
vec4 onScreen(vec3 p){
  float w = 1. - p.z/uCam.z;
  vec2 q = (uCam.xy - vec2(0., uView.x))*w + (p.xy - uCam.xy);
  return vec4(q.x/uCam.w*2. - w, -(q.y/uView.y*2. - w), p.z*uView.z + uView.w, w);
}`;

const bands = `
uniform vec4 uBand[12];               // paint on the wall: colour, and the y where it ends
vec3 paintAt(float y){ for(int i=0;i<12;i++) if(y < uBand[i].w) return uBand[i].rgb; return uBand[11].rgb; }`;

const spin = `vec3 spin(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`;

const vertexIn = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec4 aC;        // colour, gloss
layout(location=3) in vec4 iO;        // where, how big
layout(location=4) in vec4 iQ;        // turned how
layout(location=5) in vec4 iC;        // repaint, by how much
layout(location=6) in vec3 iS;        // stretch
${spin}`;

/* ---------- the shadows, flattened onto the wall and sorted by height ---------- */
export const shadowV = `${vertexIn}
uniform vec4 uView; uniform vec4 uCam;
out float vZ;
void main(){
  vec3 p = iO.xyz + spin(iQ, aP*iS*iO.w);
  vec2 q = p.xy + max(p.z, 0.)*vec2(${LAMP[0]}, ${LAMP[1]});
  vZ = p.z;
  gl_Position = vec4(q.x/uCam.w*2. - 1., 1. - (q.y - uView.x)/uView.y*2., 0., 1.);
}`;
export const shadowF = `#version 300 es
precision highp float;
in float vZ; out vec4 o;
void main(){
  float a = smoothstep(12., 40., vZ), b = smoothstep(62., 130., vZ), c = smoothstep(165., 270., vZ);
  o = vec4(1. - a, a - b, b - c, c);
}`;

export const quadV = `#version 300 es
out vec2 uv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p; gl_Position = vec4(p*2.-1., 0., 1.); }`;

export const blurF = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uD;
void main(){
  o = texture(uT, uv)*.2270270;
  o += (texture(uT, uv + uD*1.3846154) + texture(uT, uv - uD*1.3846154))*.3162162;
  o += (texture(uT, uv + uD*3.2307692) + texture(uT, uv - uD*3.2307692))*.0702703;
}`;

const shade = `
uniform sampler2D uS0, uS1, uS2, uS3; // sharp to soft
uniform vec4 uCam, uView;
uniform vec4 uFace;                   // the portrait on the page: x, y, w, h
uniform sampler2D uMask;
uniform vec3 uPx;                     // canvas pixels per page pixel; canvas height; portrait depth
vec2 toUv(vec2 p){ return vec2(p.x/uCam.w, 1. - (p.y - uView.x)/uView.y); }
vec4 soft(sampler2D t, vec2 uv){      // smooth upsampling, so the widest blur shows no squares
  vec2 s = vec2(textureSize(t, 0)), x = uv*s - .5, f = fract(x); x -= f;
  vec2 a = f*f, b = a*f, w0 = (1. - f)*(1. - f)*(1. - f)/6., w1 = (4. - 6.*a + 3.*b)/6., w3 = b/6., w2 = 1. - w0 - w1 - w3;
  vec2 g0 = w0 + w1, g1 = w2 + w3, h0 = x - .5 + w1/g0, h1 = x + 1.5 + w3/g1;
  h0 /= s; h1 /= s;
  return (texture(t, h0)*g0.x + texture(t, vec2(h1.x, h0.y))*g1.x)*g0.y + (texture(t, vec2(h0.x, h1.y))*g0.x + texture(t, h1)*g1.x)*g1.y;
}
float inFace(vec2 p){
  if(uFace.z < 1.) return 0.;
  vec2 u = (p - uFace.xy)/uFace.zw;
  if(u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return 0.;
  return texture(uMask, u).a;
}
vec2 page(){ return vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y)/uPx.x + vec2(0., uView.x); }
float above(vec3 p){                  // shadow thrown on a thing at height z by whatever is higher
  vec2 uv = toUv(p.xy + p.z*vec2(${LAMP[0]}, ${LAMP[1]}));
  if(uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return 0.;
  float s = texture(uS1, uv).g*(1. - smoothstep(4., 22., p.z)) + soft(uS2, uv).b*(1. - smoothstep(44., 100., p.z)) + soft(uS3, uv).a*(1. - smoothstep(180., 250., p.z));
  return min(s, 1.);
}`;

export const wallF = `#version 300 es
precision highp float;
out vec4 o;
${shade}
void main(){
  vec2 p = page(), uv = toUv(p);
  float s = texture(uS0, uv).r*.42 + texture(uS1, uv).g*.42 + soft(uS2, uv).b*.36 + soft(uS3, uv).a*.29;
  float m = inFace(p);
  if(m > 0.){ vec4 f = soft(uS2, toUv(p + uPx.z*vec2(${LAMP[0]}, ${LAMP[1]}))); s = mix(s, min(1., f.a)*.26, m); }
  vec2 q = (p - uCam.xy)/vec2(uCam.w, uView.y);
  float far = smoothstep(.15, 1.1, length(q*vec2(1., 1.15)))*.10*(1. - m);
  float a = 1. - (1. - min(s, .62))*(1. - far);
  a += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - .5)/255.;
  o = vec4(vec3(0., .02, .07)*a, a);
}`;

/* ---------- painted steel, enamel and glass ---------- */
export const solidV = `${vertexIn}
${project}
${bands}
uniform float uBall;
out vec3 vP, vN, vO, vW; out vec4 vC;
void main(){
  vec3 p = iO.xyz + spin(iQ, aP*iS*iO.w);
  vP = p; vN = spin(iQ, aN/iS); vO = aP;
  vC = vec4(mix(aC.rgb, iC.rgb, iC.a), aC.a);
  vW = paintAt(p.y);
  gl_Position = onScreen(p);
}`;
export const solidF = `#version 300 es
precision highp float;
in vec3 vP, vN, vO, vW; in vec4 vC; out vec4 o;
uniform float uBall;
${shade}
float card(vec3 d, vec3 c, vec3 u, vec3 v, vec2 s, float e){   // a studio light: a bright card facing the machine
  float k = dot(d, c); if(k <= .02) return 0.;
  vec3 q = d/k - c; vec2 a = abs(vec2(dot(q, u), dot(q, v))) - s;
  return smoothstep(e, -e, a.x)*smoothstep(e, -e, a.y);
}
void main(){
  vec3 N = normalize(vN), V = normalize(vec3(uCam.xy, uCam.z) - vP);
  vec3 base = pow(vC.rgb, vec3(2.2)), wall = pow(vW, vec3(2.2));
  float gloss = vC.a;
  if(uBall > .5){                     // a white band shows that the marble rolls
    float d = abs(dot(normalize(vO), normalize(vec3(.32, .9, .28)))) - .24, e = fwidth(d)*.9 + .004;
    vec3 band = vC.a > .5 ? vec3(1.) : pow(vec3(1., .2627, .078), vec3(2.2));
    base = mix(band, base, smoothstep(-e, e, d)); gloss = 1.;
  }
  vec3 L = normalize(vec3(-${LAMP[0]}, -${LAMP[1]}, 1.));
  float sh = above(vP);
  float up = .5 - .5*N.y, out_ = .5 + .5*N.z;
  vec3 room = mix(wall*.62, vec3(.96, .98, 1.), clamp(out_*.72 + up*.34 - .06, 0., 1.));
  vec3 lit = room*.46 + vec3(1., .985, .95)*max(dot(N, L), 0.)*.70*(1. - sh*.85);
  vec3 R = reflect(-V, N);
  float back = smoothstep(.25, -.55, R.z);
  vec3 env = mix(mix(vec3(.34, .37, .42), vec3(.98), smoothstep(.55, -.65, R.y)), wall*.9, back);
  float e = mix(.55, .07, gloss);
  float key = card(R, normalize(vec3(-.52, -.66, .54)), normalize(vec3(.72, -.69, 0.)), normalize(vec3(.37, .39, .84)), vec2(.42, .30), e);
  float strip = card(R, normalize(vec3(.86, -.16, .48)), vec3(0., 1., 0.), normalize(vec3(-.49, 0., .87)), vec2(.75, .07), e*.7);
  env += (key*9. + strip*2.4)*(1. - sh*.7);
  float f0 = mix(.010, .038, gloss), F = f0 + (1. - f0)*mix(.22, .5, uBall)*pow(1. - max(dot(N, V), 0.), 5.)*gloss;
  vec3 c = base*lit + env*F;
  float a = 1.;
  if(vP.z < uPx.z) a = 1. - inFace(page());
  o = vec4(pow(min(c, 1.), vec3(1./2.2))*a, a);
}`;

/* ---------- lettering printed on the parts ---------- */
export const printV = `#version 300 es
precision highp float;
layout(location=0) in vec4 iO;        // centre, half width
layout(location=1) in vec4 iQ;
layout(location=2) in vec4 iU;        // place on the sheet
layout(location=3) in vec4 iC;        // ink, half height
${spin}
${project}
out vec2 uv; out vec3 vC;
void main(){
  vec2 k = vec2(gl_VertexID&1, gl_VertexID>>1);
  vec3 p = iO.xyz + spin(iQ, vec3((k.x*2. - 1.)*iO.w, (k.y*2. - 1.)*iC.a, 0.));
  uv = iU.xy + k*iU.zw; vC = iC.rgb; gl_Position = onScreen(p);
}`;
export const printF = `#version 300 es
precision highp float;
in vec2 uv; in vec3 vC; out vec4 o; uniform sampler2D uT;
void main(){ float a = texture(uT, uv).a; if(a < .01) discard; o = vec4(vC*a, a); }`;
