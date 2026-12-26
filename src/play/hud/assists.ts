import { clamp, smooth } from '../../core/math.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { drawMark } from './glyphs.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';

type Fall = NonNullable<Extract<SimEvent, { t: 'reward' }>['fall']>;
export interface Assist { at: number; shownAt: number | null; y: number | null; label: string; points: number; team: Team; fall: Fall; }

const HOLD_S = 3.6, OUT_S = 0.5, STALE_S = 4, SHOWN = 3, HIGH = 46;

export function pushAssist(list: Assist[], a: Assist): void {
  const old = list.find((x) => x.fall.id === a.fall.id && a.at - x.at < 1);
  if (old) { old.points += a.points; old.label = 'Assist'; } else list.push(a);
}
export function assistsNow(list: Assist[], now: number): Assist[] {
  for (let i = list.length - 1; i >= 0; i--) { const { at, shownAt } = list[i]; if (shownAt === null ? now - at > STALE_S : now - shownAt > HOLD_S + OUT_S) list.splice(i, 1); }
  const up = list.slice(0, SHOWN);
  for (const a of up) a.shownAt ??= now;
  return up;
}
export class AssistStack {
  private top = 0;
  draw(p: Pen, list: Assist[], now: number, dt: number, top: number, busy: boolean) {
    const up = assistsNow(list, now);
    this.top = up.length || busy ? Math.max(this.top, top) : top;
    up.forEach((a, i) => { const to = this.top + i * HIGH * p.k; a.y = a.y === null || to > a.y ? to : to + (a.y - to) * Math.exp(-12 * dt); drawAssist(p, a, now, a.y); });
    return up.length ? this.top + up.length * HIGH * p.k : top;
  }
}
function drawAssist(p: Pen, a: Assist, now: number, y: number) {
  const { c, k, w } = p;
  const age = now - a.shownAt!, foe = getDef(a.fall.def), by = a.fall.by, head = a.label.toUpperCase(), points = `+${a.points}`, base = y + 24 * k, gap = 9 * k, mark = 25 * k;
  const hw = p.width(head, 23, 'stencil'), vw = p.width(foe.short, 17), nw = p.width(a.fall.name, 15), pw = p.width(points, 22, 'head'), full = hw + gap * 1.3 + mark + vw + gap * 0.7 + nw + gap * 1.3 + pw;
  let x = w / 2 - full / 2;
  c.globalAlpha = smooth(0, 0.18, age) * clamp((HOLD_S + OUT_S - age) / OUT_S, 0, 1);
  p.text(head, x, base + 1.5 * k, 23, C.paper, -1, 'stencil', 3.4);
  x += hw + gap * 1.3;
  drawMark(c, foe.cls, x + 10 * k, base - 6 * k, 19 * k, teamColor(a.team));
  x += mark;
  p.text(foe.short, x, base, 17, C.paper);
  x += vw + gap * 0.7;
  p.text(a.fall.name, x, base, 15, teamColor(a.team));
  p.text(points, x + nw + gap * 1.3, base + k, 22, C.signal, -1, 'head', 3.4);
  p.back(w / 2 - full / 2 - 10 * k, base - 20 * k, full + 20 * k, 26 * k);
  if (by) {
    const said = 'Finished by', car = `(${getDef(by.def).short})`, sw = p.width(said, 13.5) + 5 * k, bw = p.width(by.name, 14) + 5 * k, line = sw + bw + p.width(car, 13), x0 = w / 2 - line / 2, ours = teamColor(a.team === 'blue' ? 'red' : 'blue');
    p.text(said, x0, base + 17 * k, 13.5, C.dim);
    p.text(by.name, x0 + sw, base + 17 * k, 14, ours);
    p.text(car, x0 + sw + bw, base + 17 * k, 13, ours);
    p.back(x0 - 8 * k, base + 5 * k, line + 16 * k, 17 * k);
  }
  c.globalAlpha = 1;
}
export function rehearseAssists(p: Pen): void {
  const { c, w, k } = p;
  p.ready = true;
  c.save();
  c.translate(128 - w / 2, 0);
  const list = (['blue', 'red'] as const).map((team, id): Assist => ({ at: 0, shownAt: 0, y: 0, label: 'Assist', points: 55, team, fall: { id, name: 'Name', def: 'tiger1', by: { name: 'Name', def: 'tiger1' } } }));
  for (let i = 0; i < 10; i++) { c.clearRect(w / 2 - 128, 0, 256, HIGH * k * 2); for (const a of list) drawAssist(p, a, i ? 1 : 0.1, a.fall.id * HIGH * k); }
  c.restore();
}
