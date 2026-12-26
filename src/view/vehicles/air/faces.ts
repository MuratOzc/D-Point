import { type Face, turnOf } from './dials.ts';

export const FACE_GRID = 5;
const CELL = 256, RAD = Math.PI / 180, HEAD = "'HD Head', 'Arial Narrow', sans-serif";

type Ctx = CanvasRenderingContext2D;
const text = (c: Ctx, s: string, x: number, y: number, size: number, color: string, weight = 700) => {
  c.font = `${weight} ${size}px ${HEAD}`;
  c.fillStyle = color;
  c.fillText(s, x, y);
};
function rose(c: Ctx, r: number, ink: string) {
  const names = ['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'];
  for (let d = 0; d < 360; d += 5) {
    c.save();
    c.rotate(d * RAD);
    c.fillStyle = ink;
    const l = d % 30 === 0 ? 0.13 : d % 10 === 0 ? 0.11 : 0.06;
    c.fillRect(-r * 0.011, -r * 0.98, r * 0.022, r * l);
    if (d % 30 === 0) text(c, names[d / 30], 0, -r * 0.7, r * (d % 90 === 0 ? 0.3 : 0.24), ink);
    c.restore();
  }
}
function paint(c: Ctx, f: Face, r: number) {
  const ink = f.ink ?? '#e9e6d6', dim = '#b9b6a6';
  c.fillStyle = f.ground ?? '#0b0c0c';
  c.beginPath();
  c.arc(0, 0, r * 1.02, 0, 7);
  c.fill();
  if (f.art === 'card') { rose(c, r, ink); return; }
  if (f.scale) {
    const lo = f.scale[0][0], hi = f.scale[f.scale.length - 1][0], major = f.major!, minor = f.minor!, round = turnOf(f.scale, hi) - turnOf(f.scale, lo) === 360;
    c.lineWidth = r * 0.06;
    for (const [a, b, col] of f.arcs ?? []) {
      c.strokeStyle = col;
      c.beginPath();
      const s = (turnOf(f.scale, a) - 90) * RAD, e = (turnOf(f.scale, b) - 90) * RAD, thin = Math.abs(e - s) < 0.09;
      c.arc(0, 0, r * (thin ? 0.85 : 0.955), Math.min(s, e) - (thin ? 0.012 : 0), Math.max(s, e) + (thin ? 0.012 : 0));
      if (thin) { c.lineWidth = r * 0.26; c.stroke(); c.lineWidth = r * 0.06; } else c.stroke();
    }
    const n = Math.round((hi - lo) / minor);
    for (let i = 0; i <= n; i++) {
      const v = lo + i * minor, k = Math.abs(v / major - Math.round(v / major)) < 1e-4;
      if (round && i === n) break;
      c.save();
      c.rotate(turnOf(f.scale, v) * RAD);
      c.fillStyle = k ? ink : dim;
      c.fillRect(-r * (k ? 0.018 : 0.01), -r * 0.97, r * (k ? 0.036 : 0.02), r * (k ? 0.16 : 0.09));
      c.restore();
    }
    const many = (hi - lo) / major > 9, size = r * (many ? 0.21 : 0.25), foot = r * (round ? 0.45 : 0.52), small = r * Math.min(0.13, 1.5 / Math.max(6, f.unit?.length ?? 0));
    c.font = `500 ${small}px ${HEAD}`;
    const half = f.unit ? c.measureText(f.unit).width / 2 : 0;
    let lift = 0;
    for (let i = 0; i <= Math.round((hi - lo) / major); i++) {
      const v = lo + i * major, a = turnOf(f.scale, v) * RAD, s = f.label ? f.label(v) : String(Math.round((v / (f.div ?? 1)) * 100) / 100), x = Math.sin(a) * r * 0.66, y = -Math.cos(a) * r * 0.66;
      if (!s || (round && v === hi)) continue;
      text(c, s, x, y, size, ink);
      if (half + c.measureText(s).width / 2 > Math.abs(x) && Math.abs(y - foot) < (size + small) * 0.4) lift = Math.max(lift, foot - y + (size + small) * 0.4);
    }
    if (f.title) text(c, f.title, 0, r * (round ? 0.3 : 0.36) - lift, r * Math.min(0.15, 1.7 / Math.max(6, f.title.length)), dim);
    if (f.unit) text(c, f.unit, 0, foot - lift, small, dim, 500);
    return;
  }
  if (f.art === 'turn') {
    c.fillStyle = ink;
    for (const a of [-40, 0, 40]) { c.save(); c.rotate(a * RAD); c.fillRect(-r * 0.05, -r * 0.95, r * 0.1, r * 0.2); c.restore(); }
    text(c, f.label!(-1), -r * 0.68, -r * 0.26, r * 0.22, ink);
    text(c, f.label!(1), r * 0.68, -r * 0.26, r * 0.22, ink);
    c.strokeStyle = '#3c3f3c';
    c.lineWidth = r * 0.27;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, -r * 0.62, r * 1.12, 62 * RAD, 118 * RAD);
    c.stroke();
    c.strokeStyle = '#d9d5bf';
    c.lineWidth = r * 0.2;
    c.stroke();
    c.lineCap = 'butt';
    c.fillStyle = '#111';
    for (const s of [-1, 1]) c.fillRect(s * r * 0.14 - r * 0.012, r * 0.38, r * 0.024, r * 0.24);
    text(c, f.title, 0, r * 0.8, r * 0.12, dim);
    return;
  }
  if (f.title) text(c, f.title, 0, r * 0.9, r * 0.12, dim);
}
export function drawFaces(faces: readonly Face[]): HTMLCanvasElement {
  const el = document.createElement('canvas');
  el.width = el.height = CELL * FACE_GRID;
  // Without this the browser draws on the graphics card and builds programs for it at the first look inside: up to 1 s of standstill.
  const c = el.getContext('2d', { willReadFrequently: true })!;
  c.fillStyle = '#0b0c0c';
  c.fillRect(0, 0, el.width, el.height);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  faces.forEach((f, i) => {
    c.save();
    c.translate(((i % FACE_GRID) + 0.5) * CELL, (Math.floor(i / FACE_GRID) + 0.5) * CELL);
    paint(c, f, CELL * 0.47);
    c.restore();
  });
  return el;
}
