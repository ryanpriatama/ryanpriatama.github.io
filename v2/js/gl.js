// The renderer. One pass flattens every part onto the wall as shadow, sorted by
// height; the higher a part, the softer its shadow. A second pass draws the parts.
import * as S from './shaders.js';
import { Shape } from './shape.js';

const LEVELS = 4;

export function openStage(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const program = (v, f) => {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
        throw new Error(gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {},
      n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i),
        k = a.name.replace('[0]', '');
      u[k] = gl.getUniformLocation(p, a.name);
    }
    return { p, u };
  };
  const P = {
    shadow: program(S.shadowV, S.shadowF),
    blur: program(S.quadV, S.blurF),
    wall: program(S.quadV, S.wallF),
    solid: program(S.solidV, S.solidF),
    print: program(S.printV, S.printF),
  };

  /* ---------- parts ---------- */
  const none = gl.createVertexArray();
  const pack = s => {
    const n = s.count,
      buf = new ArrayBuffer(n * 20),
      f = new Float32Array(buf),
      b = new Int8Array(buf),
      u = new Uint8Array(buf);
    for (let i = 0; i < n; i++) {
      f[i * 5] = s.p[i * 3];
      f[i * 5 + 1] = s.p[i * 3 + 1];
      f[i * 5 + 2] = s.p[i * 3 + 2];
      b[i * 20 + 12] = s.n[i * 3] * 127;
      b[i * 20 + 13] = s.n[i * 3 + 1] * 127;
      b[i * 20 + 14] = s.n[i * 3 + 2] * 127;
      u[i * 20 + 16] = s.c[i * 4];
      u[i * 20 + 17] = s.c[i * 4 + 1];
      u[i * 20 + 18] = s.c[i * 4 + 2];
      u[i * 20 + 19] = s.c[i * 4 + 3];
    }
    return buf;
  };
  const fill = (m, s, use) => {
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.bufferData(gl.ARRAY_BUFFER, pack(s), use);
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(s.i), use);
    gl.bindVertexArray(null);
    m.n = s.i.length;
  };
  function part(shape, moving = false) {
    const m = { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), n: 0 };
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 20, 16);
    m.reshape = s => fill(m, s, moving ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    m.drop = () => {
      gl.deleteVertexArray(m.vao);
      gl.deleteBuffer(m.vb);
      gl.deleteBuffer(m.ib);
    };
    m.reshape(shape);
    return m;
  }
  // Many copies of one part: place+scale, turn, paint, stretch = 15 floats each.
  const STRIDE = 15;
  function crowd(shape, max) {
    const m = part(shape);
    m.max = max;
    m.data = new Float32Array(max * STRIDE);
    m.many = 0;
    m.xb = gl.createBuffer();
    gl.bindVertexArray(m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.xb);
    gl.bufferData(gl.ARRAY_BUFFER, m.data.byteLength, gl.DYNAMIC_DRAW);
    [
      [3, 4, 0],
      [4, 4, 16],
      [5, 4, 32],
      [6, 3, 48],
    ].forEach(([l, n, o]) => {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, n, gl.FLOAT, false, STRIDE * 4, o);
      gl.vertexAttribDivisor(l, 1);
    });
    gl.bindVertexArray(null);
    m.clear = () => {
      m.many = 0;
    };
    m.put = (x, y, z, s, q, c, a = 1, sx = 1, sy = 1, sz = 1) => {
      if (m.many >= max) return;
      const d = m.data;
      let o = m.many++ * STRIDE;
      d[o++] = x;
      d[o++] = y;
      d[o++] = z;
      d[o++] = s;
      d[o++] = q[0];
      d[o++] = q[1];
      d[o++] = q[2];
      d[o++] = q[3];
      d[o++] = c ? c[0] : 0;
      d[o++] = c ? c[1] : 0;
      d[o++] = c ? c[2] : 0;
      d[o++] = c ? a : 0;
      d[o++] = sx;
      d[o++] = sy;
      d[o] = sz;
    };
    m.send = () => {
      if (m.many) {
        gl.bindBuffer(gl.ARRAY_BUFFER, m.xb);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, m.many * STRIDE);
      }
    };
    const drop = m.drop;
    m.drop = () => {
      drop();
      gl.deleteBuffer(m.xb);
    };
    return m;
  }

  /* ---------- lettering ---------- */
  const sheet = gl.createTexture();
  let words = {};
  const pv = gl.createVertexArray(),
    pb = gl.createBuffer(),
    PM = 64,
    pd = new Float32Array(PM * 16);
  let pn = 0;
  gl.bindVertexArray(pv);
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.bufferData(gl.ARRAY_BUFFER, pd.byteLength, gl.DYNAMIC_DRAW);
  for (let l = 0; l < 4; l++) {
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 64, l * 16);
    gl.vertexAttribDivisor(l, 1);
  }
  gl.bindVertexArray(null);
  function letter(list, font) {
    // write every word once on a sheet
    const c = document.createElement('canvas'),
      H = 160,
      W = 2048;
    c.width = W;
    c.height = 1024;
    const x = c.getContext('2d');
    x.font = font;
    x.textBaseline = 'alphabetic';
    x.fillStyle = '#fff';
    let px = 4,
      py = 0;
    words = {};
    for (const w of list) {
      const wd = Math.ceil(x.measureText(w).width) + 8;
      if (px + wd > W) {
        px = 4;
        py += H;
      }
      x.fillText(w, px + 4, py + 117);
      words[w] = { u: px / W, v: py / 1024, w: wd / W, h: H / 1024, r: wd / H };
      px += wd + 6;
    }
    gl.bindTexture(gl.TEXTURE_2D, sheet);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  const print = (word, x, y, z, size, q, col) => {
    // size: height of the letters' line
    const w = words[word];
    if (!w || pn >= PM) return;
    pd.set(
      [x, y, z, (size * w.r) / 2, q[0], q[1], q[2], q[3], w.u, w.v, w.w, w.h, col[0], col[1], col[2], size / 2],
      pn++ * 16,
    );
  };

  /* ---------- the portrait's outline, so wire can pass behind him ---------- */
  const mask = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, mask);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  let masked = false;
  function outline(img) {
    try {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = Math.round((512 * img.naturalHeight) / img.naturalWidth);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      gl.bindTexture(gl.TEXTURE_2D, mask);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      for (const [k, v] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      masked = true;
    } catch {
      masked = false;
    }
  }

  /* ---------- shadow sheets, each half the size of the one before ---------- */
  let sheets = [],
    sw = 0,
    sh = 0;
  function sheetsFor(w, h) {
    if (w === sw && h === sh) return;
    sw = w;
    sh = h;
    for (const s of sheets)
      for (const t of s) {
        gl.deleteTexture(t.t);
        gl.deleteFramebuffer(t.f);
      }
    sheets = [];
    for (let l = 0; l < LEVELS; l++) {
      const W = Math.max(4, w >> l),
        H = Math.max(4, h >> l);
      sheets.push(
        [0, 1].map(() => {
          const t = gl.createTexture(),
            f = gl.createFramebuffer();
          gl.bindTexture(gl.TEXTURE_2D, t);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          for (const [k, v] of [
            [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
            [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
            [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
            [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
          ])
            gl.texParameteri(gl.TEXTURE_2D, k, v);
          gl.bindFramebuffer(gl.FRAMEBUFFER, f);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
          return { t, f, W, H };
        }),
      );
    }
  }
  const pass = (to, from, dx, dy) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
    gl.viewport(0, 0, to.W, to.H);
    gl.bindTexture(gl.TEXTURE_2D, from.t);
    gl.uniform2f(P.blur.u.uD, dx / from.W, dy / from.H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const one = () => {
    gl.vertexAttrib4f(3, 0, 0, 0, 1);
    gl.vertexAttrib4f(4, 0, 0, 0, 1);
    gl.vertexAttrib4f(5, 0, 0, 0, 0);
    gl.vertexAttrib3f(6, 1, 1, 1);
  };
  const drawAll = (list, balls, u) => {
    for (const d of list) {
      if (d.many !== undefined) {
        if (d.many) {
          gl.bindVertexArray(d.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, d.n, gl.UNSIGNED_INT, 0, d.many);
        }
      } else {
        one();
        gl.bindVertexArray(d.vao);
        gl.drawElements(gl.TRIANGLES, d.n, gl.UNSIGNED_INT, 0);
      }
    }
    if (balls.many) {
      if (u) gl.uniform1f(u, 1);
      gl.bindVertexArray(balls.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, balls.n, gl.UNSIGNED_INT, 0, balls.many);
      if (u) gl.uniform1f(u, 0);
    }
  };

  /* v: { W, top, H, vx, vy, D, scale, bands, face, faceZ } */
  function frame(v, list, balls) {
    const cw = Math.round(v.W * v.scale),
      ch = Math.round(v.H * v.scale);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    sheetsFor(Math.round(v.W / 2), Math.round(v.H / 2));
    for (const d of list) d.send?.();
    balls.send();

    const near = 760,
      far = -60,
      A = (-(1 - near / v.D) - (1 - far / v.D)) / (near - far),
      B = 1 - far / v.D - A * far;
    const common = u => {
      gl.uniform4f(u.uCam, v.vx, v.vy, v.D, v.W);
      gl.uniform4f(u.uView, v.top, v.H, A, B);
    };

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    const s0 = sheets[0][0];
    gl.bindFramebuffer(gl.FRAMEBUFFER, s0.f);
    gl.viewport(0, 0, s0.W, s0.H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(P.shadow.p);
    common(P.shadow.u);
    drawAll(list, balls);

    gl.disable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.useProgram(P.blur.p);
    gl.bindVertexArray(none);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(P.blur.u.uT, 0);
    for (let l = 1; l < LEVELS; l++) {
      const [a, b] = sheets[l],
        d = [0, 0.5, 0.62, 0.7][l];
      pass(b, sheets[l - 1][0], d * 2, 0);
      pass(a, b, 0, d);
    }
    pass(sheets[0][1], s0, 0.5, 0);
    pass(s0, sheets[0][1], 0, 0.5);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const shaded = p => {
      gl.useProgram(p.p);
      common(p.u);
      for (let l = 0; l < LEVELS; l++) {
        gl.activeTexture(gl.TEXTURE0 + l);
        gl.bindTexture(gl.TEXTURE_2D, sheets[l][0].t);
        if (p.u['uS' + l]) gl.uniform1i(p.u['uS' + l], l);
      }
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, mask);
      gl.uniform1i(p.u.uMask, 4);
      gl.uniform4f(p.u.uFace, v.face.x, v.face.y, masked ? v.face.w : 0, v.face.h);
      gl.uniform3f(p.u.uPx, v.scale, ch, v.faceZ);
      gl.activeTexture(gl.TEXTURE0);
    };
    shaded(P.wall);
    gl.bindVertexArray(none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    shaded(P.solid);
    gl.uniform4fv(P.solid.u.uBand, v.bands);
    gl.uniform1f(P.solid.u.uBall, 0);
    drawAll(list, balls, P.solid.u.uBall);

    if (pn) {
      gl.useProgram(P.print.p);
      common(P.print.u);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.uniform1i(P.print.u.uT, 0);
      gl.bindVertexArray(pv);
      gl.bindBuffer(gl.ARRAY_BUFFER, pb);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pd, 0, pn * 16);
      gl.depthMask(false);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pn);
      gl.depthMask(true);
      pn = 0;
    }
    gl.bindVertexArray(null);
  }

  const marbles = crowd(new Shape().paint('#ff4314').ball(1, 26, 16), 900);
  return { gl, part, crowd, letter, print, outline, frame, marbles };
}
