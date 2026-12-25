import { INK, rgb } from '../paint.js';

export const RATE = 1.05; // seconds between marbles
export const TAU = Math.PI * 2;
export const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1];
export const BLACK = rgb(INK);

// Random numbers that come out the same on every visit.
export const spread = seed => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// From 0 to 1, a little too far, and back.
export const pop = t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2);
