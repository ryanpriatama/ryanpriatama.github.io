export const INK = '#0a0a0a',
  CYAN = '#009fce',
  YELLOW = '#ffc928',
  WHITE = '#ffffff',
  BALL = '#ff4314';
export const rgb = hex => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
