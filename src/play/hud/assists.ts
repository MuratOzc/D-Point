import { clamp, smooth } from '../../core/math.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { C, teamColor } from '../../view/colours.ts';
import { BARE, T, type Pen } from './pen.ts';
import { told } from '../../words/index.ts';

type Fall = NonNullable<Extract<SimEvent, { t: 'reward' }>['fall']>;
export interface Assist { at: number; shownAt: number | null; y: number | null; label: string; points: number; team: Team; fall: Fall; }

const HOLD_S = 3.6, OUT_S = 0.5, STALE_S = 4, SHOWN = 3, HIGH = 33;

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
  const { c, k, w } = p, age = now - a.shownAt!, label = told(a.label), car = getDef(a.fall.def).short, points = `+${a.points}`, gap = 9 * k, base = y + 20 * k, hw = p.width(label, T.t5, 'head'), vw = p.width(car, T.t5, 'head'), full = hw + vw + p.width(points, T.t5, 'head') + gap * 2;
  const x = p.snap(w / 2 - full / 2);
  c.globalAlpha = smooth(0, 0.18, age) * clamp((HOLD_S + OUT_S - age) / OUT_S, 0, 1);
  p.text(label, x, base, T.t5, C.paper, -1, 'head', BARE);
  p.text(car, x + gap + hw, base, T.t5, teamColor(a.team), -1, 'head', BARE);
  p.text(points, x + full, base, T.t5, C.signal, 1, 'head', BARE);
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
