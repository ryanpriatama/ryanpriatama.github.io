// Draws the dots. Knows nothing about the page: main.js tells it which scene
// it is in, where on screen the scene sits, and what the visitor is pressing.

import { STRIDE } from './shapes.js';
import {
  DOT_VERTEX, DOT_FRAGMENT, PHOTO_VERTEX, PHOTO_FRAGMENT,
  QUAD_VERTEX, BLUR_FRAGMENT, FINISH_FRAGMENT,
} from './shaders.js';

const SCENES = 9;
export const CAMERA = 6;            // distance from camera to the middle of a scene

export class Stage {
  constructor(canvas, count) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.canvas = canvas;
    this.count = count;
    this.skip = 1;                  // 2 draws every other dot, for slow machines
    this.shapes = [];
    this.state = new Float32Array(SCENES);
    this.clock = new Float32Array(SCENES);
    this.view = { yaw: 0, pitch: 0, x: 0, y: 0, scale: 300 };
    this.pointer = [0, 0, 0, 120];
    this.time = 0; this.burst = 99; this.dissolve = 1; this.gain = 1; this.position = 0;

    this.dots = this.program(DOT_VERTEX, DOT_FRAGMENT);
    this.photo = this.program(PHOTO_VERTEX, PHOTO_FRAGMENT);
    this.blur = this.program(QUAD_VERTEX, BLUR_FRAGMENT);
    this.finish = this.program(QUAD_VERTEX, FINISH_FRAGMENT);
    this.vao = gl.createVertexArray();
    this.empty = gl.createVertexArray();
    this.float = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.bloom = true;
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);
  }

  program(vertex, fragment) {
    const gl = this.gl, program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const name = gl.getActiveUniform(program, i).name.replace('[0]', '');
      at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  /** Give a scene its dots. Scenes can arrive in any order, and can be replaced. */
  setShape(scene, data) {
    const gl = this.gl;
    this.shapes[scene] ??= gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.shapes[scene]);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.bound = null;
  }

  setPortrait({ data, extra, cells, half }, image) {
    const gl = this.gl;
    this.setShape(1, data);
    this.cells = cells; this.half = half;
    this.ink = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ink);
    gl.bufferData(gl.ARRAY_BUFFER, extra, gl.STATIC_DRAW);
    this.photograph = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.photograph);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  resize(width, height, dpr) {
    this.width = width; this.height = height; this.dpr = dpr;
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (this.canvas.width === w && this.canvas.height === h && this.targets) return;
    this.canvas.width = w; this.canvas.height = h;
    const gl = this.gl;
    for (const t of Object.values(this.targets ?? {})) { gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.buffer); }
    const target = (tw, th) => {
      const texture = gl.createTexture(), buffer = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      if (this.float) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, tw, th, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      return { texture, buffer, w: tw, h: th };
    };
    const part = n => [Math.max(2, Math.round(w / n)), Math.max(2, Math.round(h / n))];
    this.targets = { full: target(w, h), near: target(...part(4)), nearB: target(...part(4)), far: target(...part(12)), farB: target(...part(12)) };
  }

  /** Turn the word on stage into another one. */
  swapWord(data) {
    const gl = this.gl, next = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, next);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    if (this.swap) gl.deleteBuffer(this.swap.from);
    this.swap = { from: this.shapes[7], mix: 0 };
    this.shapes[7] = next;
    this.bound = null;
  }

  /** Which two scenes are on, and how far between them we are. */
  get pair() {
    const last = this.shapes.length - 1, p = Math.max(0, Math.min(last, this.position));
    let from = Math.floor(p), mix = p - from;
    if (from === last) { from = last; mix = 0; }
    let to = mix > 0 ? from + 1 : from;
    if (!this.shapes[to]) { to = from; mix = 0; }
    if (this.swap) {
      if (from === 7 && to === 7 && this.swap.mix < 1) return [7, 7, this.swap.mix, this.swap.from];
      this.gl.deleteBuffer(this.swap.from);
      this.swap = null; this.bound = null;
    }
    return [from, to, mix, this.shapes[from]];
  }

  bindPair(first, second) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if (this.bound?.[0] === first && this.bound[1] === second && this.bound[2] === this.skip) return;
    this.bound = [first, second, this.skip];
    const attribute = (slot, size, stride, offset) => {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, stride * this.skip, offset);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, first); attribute(0, 4, STRIDE * 4, 0); attribute(1, 4, STRIDE * 4, 16);
    gl.bindBuffer(gl.ARRAY_BUFFER, second); attribute(2, 4, STRIDE * 4, 0); attribute(3, 4, STRIDE * 4, 16);
    if (this.ink) { gl.bindBuffer(gl.ARRAY_BUFFER, this.ink); attribute(4, 4, 24, 0); attribute(5, 2, 24, 16); }
  }

  render() {
    const { gl, targets, view } = this, [from, to, mix, first] = this.pair;
    if (!targets || !first) return;
    const cam = [view.yaw, view.pitch, CAMERA, view.scale], place = [view.x, view.y, this.width, this.height];

    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.full.buffer);
    gl.viewport(0, 0, targets.full.w, targets.full.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    {
      const { program, at } = this.dots;
      gl.useProgram(program);
      this.bindPair(first, this.shapes[to]);
      gl.uniform1i(at.uFrom, from); gl.uniform1i(at.uTo, to); gl.uniform1i(at.uMoving, mix > 0 ? 1 : 0); gl.uniform1f(at.uMix, mix);
      gl.uniform1f(at.uTime, this.time); gl.uniform1f(at.uDpr, this.dpr); gl.uniform1f(at.uBurst, this.burst);
      gl.uniform1f(at.uDissolve, this.dissolve); gl.uniform1f(at.uGain, this.gain * Math.sqrt(this.skip));
      gl.uniform4fv(at.uCam, cam); gl.uniform4fv(at.uView, place); gl.uniform4fv(at.uPointer, this.pointer);
      gl.uniform1fv(at.uState, this.state); gl.uniform1fv(at.uClock, this.clock);
      gl.drawArrays(gl.POINTS, 0, Math.floor(this.count / this.skip));
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.empty);

    if (this.bloom) {
      const { program, at } = this.blur;
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      const pass = (source, out, dx, dy) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, out.buffer);
        gl.viewport(0, 0, out.w, out.h);
        gl.bindTexture(gl.TEXTURE_2D, source.texture);
        gl.uniform2f(at.uStep, dx / out.w, dy / out.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      const { full, near, nearB, far, farB } = targets;
      pass(full, nearB, .5, .5); pass(nearB, near, 1, 0); pass(near, nearB, 0, 1); pass(nearB, near, 1.6, 0);
      pass(near, farB, 1, 0); pass(farB, far, 0, 1); pass(far, farB, 1.8, 0); pass(farB, far, 0, 1.8);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    {
      const { program, at } = this.finish;
      gl.useProgram(program);
      [['uDots', targets.full], ['uNear', targets.near], ['uFar', targets.far]].forEach(([name, t], i) => {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.texture); gl.uniform1i(at[name], i);
      });
      gl.uniform1f(at.uBloom, this.bloom ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // the photograph goes on last, untouched by glow or tone mapping
    if (this.photograph && this.dissolve < 1 && (from === 1 || to === 1)) {
      const { program, at } = this.photo;
      gl.useProgram(program);
      gl.enable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.photograph); gl.uniform1i(at.uPhoto, 0);
      gl.uniform2fv(at.uCells, this.cells); gl.uniform2fv(at.uHalf, this.half);
      gl.uniform4fv(at.uCam, cam); gl.uniform4fv(at.uView, place); gl.uniform4fv(at.uPointer, this.pointer);
      gl.uniform1f(at.uDissolve, this.dissolve); gl.uniform1f(at.uGain, this.gain);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  /** Where a point of the scene lands on screen, in css px. Mirrors the shader. */
  project(x, y, z) {
    const { yaw, pitch, scale } = this.view;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const qx = cy * x + sy * z, qz = cy * z - sy * x, qy = cp * y - sp * qz, w = CAMERA - (sp * y + cp * qz);
    return [
      this.width / 2 * (1 + this.view.x) + qx * CAMERA / w * scale,
      this.height / 2 * (1 - this.view.y) - qy * CAMERA / w * scale,
    ];
  }
}
