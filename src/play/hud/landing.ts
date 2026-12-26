import { clamp } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { PATH, kmh10, type Guidance, type Tone } from './approach.ts';
import type { HudFrame } from './frame.ts';
import { drawBits, hintBits, lineWidth } from './hint.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';

type Service = NonNullable<VehicleState['service']>;
interface Cell { name: string; value: string; note: string; tone: Tone; arrow?: 'up' | 'down' | 'left' | 'right'; share?: number; }

const INK: Record<Tone, string> = { good: C.paper, act: C.signal, bad: C.red };
const GAP = 600, SHOWN = 4, HALF_W = 34, HALF_H = 17, STRIP = 22, NEAR = 2;
const a = spot(), b = spot();

function edge(p: Pen, f: HudFrame, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  toScreen(f.camera, p.w, p.h, x0, y0, z0, a);
  toScreen(f.camera, p.w, p.h, x1, y1, z1, b);
  if (a.depth < NEAR && b.depth < NEAR) return;
  if (a.depth < NEAR || b.depth < NEAR) {
    const t = (NEAR - a.depth) / (b.depth - a.depth);
    toScreen(f.camera, p.w, p.h, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t, a.depth < NEAR ? a : b);
  }
  p.c.moveTo(a.x, a.y);
  p.c.lineTo(b.x, b.y);
}

export function drawFrames(p: Pen, f: HudFrame, g: Guidance): void {
  if (g.leg !== 'home' && g.leg !== 'final' && g.leg !== 'flare') return;
  const { c } = p, map = f.session.map, field = map.spawns[f.me.team].airfield, glass = f.view === 'cockpit' && f.def!.era === 'modern', col = glass ? C.phosphor : C.paper;
  const rx = -g.dirZ, rz = g.dirX, half = field.length / 2, lift = (f.def as AirDef).gearHeight;
  if (g.leg === 'home' && (g.ahead < 2000 || g.dist > 9000)) return;
  p.aroundPlates();
  if (g.leg !== 'home') {
    c.beginPath();
    const at = (s: number, l: number): [number, number, number] => { const x = field.x + g.dirX * s + rx * l, z = field.z + g.dirZ * s + rz * l; return [x, map.height(x, z) + 0.4, z]; };
    const touch = (g.x - field.x) * g.dirX + (g.z - field.z) * g.dirZ;
    for (const l of [-STRIP, STRIP]) for (let i = 0; i < 6; i++) edge(p, f, ...at(-half + (i * half) / 3, l), ...at(-half + ((i + 1) * half) / 3, l));
    edge(p, f, ...at(-half, -STRIP), ...at(-half, STRIP));
    edge(p, f, ...at(half, -STRIP), ...at(half, STRIP));
    p.ink(col, 1.4, 1.6);
    c.beginPath();
    for (const s of [-1, 1]) { edge(p, f, ...at(touch - 60, s * 7), ...at(touch + 60, s * 7)); edge(p, f, ...at(touch - 60, s * 11), ...at(touch + 60, s * 11)); }
    p.ink(g.leg === 'flare' ? C.signal : col, 2.4, 1.6);
  }
  if (g.leg === 'flare') { c.restore(); return; }
  const first = Math.max(1, Math.ceil((g.ahead - SHOWN * GAP - 90) / GAP)), last = Math.min(8, Math.floor((g.ahead - 90) / GAP));
  for (let i = last; i >= first; i--) {
    const s = i * GAP, x = g.x - g.dirX * s, z = g.z - g.dirZ * s, y = g.y + lift + s * PATH, e = HALF_W * 0.42, u = HALF_H * 0.6;
    c.globalAlpha = clamp(1 - (g.ahead - s) / (GAP * (SHOWN + 1.5)), 0.25, 0.95);
    c.beginPath();
    for (const q of [-1, 1]) for (const t of [-1, 1]) {
      const cx = x + rx * HALF_W * q, cz = z + rz * HALF_W * q, cy = y + HALF_H * t;
      edge(p, f, cx - rx * e * q, cy, cz - rz * e * q, cx, cy, cz);
      edge(p, f, cx, cy, cz, cx, cy - u * t, cz);
    }
    p.ink(col, i === last ? 2.6 : 1.8, 2);
  }
  p.restore();
}

function arrow(p: Pen, x: number, y: number, dir: NonNullable<Cell['arrow']>, color: string) {
  const { k, c } = p, turn = { up: 0, right: 1, down: 2, left: 3 }[dir] * (Math.PI / 2);
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.moveTo(0, -7 * k); c.lineTo(6 * k, 1 * k); c.lineTo(2 * k, 1 * k); c.lineTo(2 * k, 7 * k); c.lineTo(-2 * k, 7 * k); c.lineTo(-2 * k, 1 * k); c.lineTo(-6 * k, 1 * k);
  c.closePath();
  c.strokeStyle = C.halo;
  c.lineWidth = 3 * k;
  c.stroke();
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function panel(p: Pen, line: string, tone: Tone, tail: string, cells: readonly Cell[], floor: number) {
  const { k, w } = p, cell = 142 * k, full = cells.length * cell, y = floor - (cells.length ? (cells[0].share === undefined ? 70 : 82) : 16) * k, bits = hintBits(line), lw = lineWidth(p, bits), tw = tail ? p.width(tail, 17) + 16 * k : 0, pw = lw + tw + 28 * k, x0 = w / 2 - pw / 2;
  if (cells.length) p.rect(w / 2 - full / 2, y + 10 * k, full, (cells[0].share === undefined ? 54 : 66) * k, `rgba(12,16,14,${Math.max(0.46, p.veil).toFixed(2)})`);
  p.rect(x0, y - 22 * k, pw, 32 * k, C.plate);
  p.rect(x0, y - 22 * k, 4 * k, 32 * k, INK[tone]);
  drawBits(p, bits, x0 + 16 * k, y, INK[tone]);
  if (tail) p.text(tail, x0 + pw - 12 * k, y, 17, C.paper, 1, 'text', 0);
  cells.forEach((q, i) => {
    const x = w / 2 - full / 2 + i * cell + 12 * k, col = INK[q.tone];
    p.text(q.name, x, y + 32 * k, 14, C.dim);
    p.text(q.value, x, y + 55 * k, 24, col, -1, 'head');
    const vw = p.width(q.value, 24, 'head');
    if (q.arrow) arrow(p, x + vw + 13 * k, y + 47 * k, q.arrow, col);
    if (q.note) p.text(q.note, x + vw + (q.arrow ? 25 : 7) * k, y + 55 * k, 13, C.paper);
    if (q.share !== undefined) {
      p.rect(x - k, y + 62 * k, cell - 20 * k, 6 * k, C.halo);
      p.rect(x, y + 63 * k, (cell - 22 * k) * clamp(q.share, 0, 1), 4 * k, col);
    }
  });
}

const metres = (m: number) => `${Math.round(Math.abs(m) / 5) * 5} m`;
function flightCells(g: Guidance): Cell[] {
  const fast = g.speed > g.want * 1.15, slow = g.speed < g.want * 0.88, gear: Cell = { name: 'Landing gear', value: g.gear === 'down' ? 'Down' : g.gear === 'up' ? 'Up' : 'Gone', note: '', tone: g.gear === 'down' ? 'good' : g.gear === 'gone' ? 'bad' : g.leg === 'flare' ? 'bad' : 'act' };
  const speed: Cell = { name: `Speed, aim for ${kmh10(g.want)}`, value: String(Math.round(g.speed * 3.6)), note: fast || slow ? '' : 'km/h', tone: fast || slow ? 'act' : 'good', ...(fast ? { arrow: 'down' as const } : slow ? { arrow: 'up' as const } : {}) };
  const off = Math.abs(g.across) > g.slack.across, line: Cell = { name: 'Centre line', value: off ? metres(g.across) : 'On it', note: '', tone: off ? 'act' : 'good', ...(off ? { arrow: g.across > 0 ? 'left' as const : 'right' as const } : {}) };
  if (g.leg === 'flare') {
    const hard = g.sink > g.sinkMax * 0.8;
    return [speed, { name: 'Wheels above ground', value: `${Math.max(0, Math.round(g.wheels))} m`, note: '', tone: 'good' }, { name: `Sinking, limit ${g.sinkMax.toFixed(1)}`, value: g.sink.toFixed(1), note: hard ? '' : 'm/s', tone: g.sink > g.sinkMax ? 'bad' : hard ? 'act' : 'good', ...(hard ? { arrow: 'up' as const } : {}) }, gear];
  }
  const high = g.high > g.slack.high, low = g.high < -g.slack.high;
  return [speed, { name: high ? 'Above the path' : low ? 'Below the path' : 'Glide path', value: high || low ? metres(g.high) : 'On it', note: '', tone: low && g.high < -g.slack.high * 1.6 ? 'bad' : high || low ? 'act' : 'good', ...(high ? { arrow: 'down' as const } : low ? { arrow: 'up' as const } : {}) }, line, gear];
}
const work = (name: string, share: number): Cell => ({ name, value: share >= 0.999 ? 'Done' : `${Math.floor(share * 100)} %`, note: '', tone: share >= 0.999 ? 'good' : 'act', share });

export function drawService(p: Pen, s: Service, line: string, floor: number): void {
  const cells = [work('Repair', s.repair), work('Ammunition', s.rearm)];
  if (s.fuel < 1) cells.push(work('Fuel', s.fuel));
  panel(p, line, 'good', '', cells, floor);
}
export function drawLanding(p: Pen, g: Guidance, s: Service | null, floor: number): void {
  if (g.leg === 'serve' && s) drawService(p, s, g.cue.text, floor);
  else if (g.leg === 'final' || g.leg === 'flare') panel(p, g.cue.text, g.cue.tone, '', flightCells(g), floor);
  else if (g.leg !== 'home' || g.dist < 8000) panel(p, g.cue.text, g.cue.tone, '', [], floor);
}
