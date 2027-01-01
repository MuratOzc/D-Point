import { clamp } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { kmh10, type Guidance, type Tone } from './approach.ts';
import { drawBits, hintBits, lineWidth } from './hint.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { named, phrase } from '../../words/index.ts';

type Service = NonNullable<VehicleState['service']>;
interface Cell { name: string; value: string; note: string; tone: Tone; arrow?: 'up' | 'down' | 'left' | 'right'; share?: number; }

const INK: Record<Tone, string> = { good: C.paper, act: C.signal, bad: C.red };

function arrow(p: Pen, x: number, y: number, dir: NonNullable<Cell['arrow']>, color: string) {
  const { k } = p;
  p.path.start(x, y, { up: 0, right: 1, down: 2, left: 3 }[dir] * (Math.PI / 2));
  p.path.move(0, -7 * k); p.path.to(6 * k, 1 * k); p.path.to(2 * k, 1 * k); p.path.to(2 * k, 7 * k); p.path.to(-2 * k, 7 * k); p.path.to(-2 * k, 1 * k); p.path.to(-6 * k, 1 * k);
  p.path.close();
  p.path.stroke(C.halo, 3 * k);
  p.path.fill(color);
}

function panel(p: Pen, line: string, tone: Tone, tail: string, cells: readonly Cell[], floor: number) {
  const { k, w } = p, cell = 142 * k, full = cells.length * cell, y = floor - (cells.length ? (cells[0].share === undefined ? 70 : 82) : 16) * k, bits = hintBits(line), lw = lineWidth(p, bits), tw = tail ? p.width(tail, 20) + 16 * k : 0, pw = lw + tw + 28 * k, x0 = w / 2 - pw / 2;
  if (cells.length) p.rect(w / 2 - full / 2, y + 10 * k, full, (cells[0].share === undefined ? 54 : 66) * k, C.plate);
  p.rect(x0, y - 27 * k, pw, 38 * k, C.plate);
  p.rect(x0, y - 27 * k, 4 * k, 38 * k, INK[tone]);
  drawBits(p, bits, x0 + 16 * k, y, INK[tone]);
  if (tail) p.text(tail, x0 + pw - 12 * k, y, 20, C.paper, 1, 'text', 0);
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
  const fast = g.speed > g.want * 1.15, slow = g.speed < g.want * 0.88, gear: Cell = { name: phrase`Landing gear`, value: g.gear === 'down' ? phrase`Down` : g.gear === 'up' ? phrase`Up` : phrase`Gone`, note: '', tone: g.gear === 'down' ? 'good' : g.gear === 'gone' ? 'bad' : g.leg === 'flare' ? 'bad' : 'act' };
  const speed: Cell = { name: phrase`Speed, aim for ${kmh10(g.want)}`, value: String(Math.round(g.speed * 3.6)), note: fast || slow ? '' : named('km/h'), tone: fast || slow ? 'act' : 'good', ...(fast ? { arrow: 'down' as const } : slow ? { arrow: 'up' as const } : {}) };
  const off = Math.abs(g.across) > g.slack.across, line: Cell = { name: phrase`Centre line`, value: off ? metres(g.across) : phrase`On it`, note: '', tone: off ? 'act' : 'good', ...(off ? { arrow: g.across > 0 ? 'left' as const : 'right' as const } : {}) };
  if (g.leg === 'flare') {
    const hard = g.sink > g.sinkMax * 0.8;
    return [speed, { name: phrase`Wheels above ground`, value: `${Math.max(0, Math.round(g.wheels))} m`, note: '', tone: 'good' }, { name: phrase`Sinking, limit ${g.sinkMax.toFixed(1)}`, value: g.sink.toFixed(1), note: hard ? '' : 'm/s', tone: g.sink > g.sinkMax ? 'bad' : hard ? 'act' : 'good', ...(hard ? { arrow: 'up' as const } : {}) }, gear];
  }
  const high = g.high > g.slack.high, low = g.high < -g.slack.high;
  return [speed, { name: high ? phrase`Above the path` : low ? phrase`Below the path` : phrase`Glide path`, value: high || low ? metres(g.high) : phrase`On it`, note: '', tone: low && g.high < -g.slack.high * 1.6 ? 'bad' : high || low ? 'act' : 'good', ...(high ? { arrow: 'down' as const } : low ? { arrow: 'up' as const } : {}) }, line, gear];
}
const work = (name: string, share: number): Cell => ({ name, value: share >= 0.999 ? phrase`Done` : phrase`${Math.floor(share * 100)} %`, note: '', tone: share >= 0.999 ? 'good' : 'act', share });

export function drawService(p: Pen, s: Service, line: string, floor: number): void {
  const cells = [work(phrase`Repair`, s.repair), work(phrase`Ammunition`, s.rearm)];
  if (s.fuel < 1) cells.push(work(phrase`Fuel`, s.fuel));
  panel(p, line, 'good', '', cells, floor);
}
export function drawLanding(p: Pen, g: Guidance, s: Service | null, floor: number): void {
  if (g.leg === 'serve' && s) drawService(p, s, g.cue.text, floor);
  else if (g.leg === 'final' || g.leg === 'flare') panel(p, g.cue.text, g.cue.tone, '', flightCells(g), floor);
  else if (g.leg !== 'home' || g.dist < 8000) panel(p, g.cue.text, g.cue.tone, '', [], floor);
}
