import type { ModuleType } from '../../core/types/armour.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { RANK as WEIGHT, type Listener } from '../../view/xray/turn.ts';
import { store } from '../store.ts';
import type { HudFrame } from './frame.ts';
import { drawHarm, type Harm } from './glyphs.ts';
import { decisive } from './panels.ts';
import { C } from '../../view/colours.ts';
import { T, type Pen } from './pen.ts';
import type { Room } from './small.ts';

export interface Loss { sign: Harm; out: boolean; }
const SIGN: Record<ModuleType, Harm> = {
  ammo: 'ammo', fuel: 'fuel', engine: 'engine', transmission: 'engine', radiator: 'engine', breech: 'breech', autoloader: 'breech', launcher: 'breech', barrel: 'gun', track_l: 'track', track_r: 'track', gear: 'track',
  traverse: 'turret', elevation: 'turret', optics: 'aim', radar: 'wire', radio: 'wire', wing_l: 'wing', wing_r: 'wing', tail: 'wing', controls: 'wing', rotor: 'rotor', tail_rotor: 'rotor',
};
const ORDER = [...new Set(Object.values(SIGN))];
const ALL_LOST: readonly (DeathCause | null)[] = ['ammo', 'fuel', 'overpressure', 'nuke'];

/** What a hit came to: burning and broken parts, once for each kind, then the men; what is out before what is only hurt. */
export function lossesOf(def: VehicleDef, r: Pick<HitReport, 'crewHp' | 'moduleHp' | 'deathCause' | 'parts'>): Loss[] {
  const all = ALL_LOST.includes(r.deathCause), parts = new Set(def.modules.flatMap((m, i) => (r.moduleHp[i] <= 0 ? [SIGN[m.type]] : [])));
  if (r.deathCause === 'ammo' || r.deathCause === 'fuel') parts.add(r.deathCause);
  const out: Loss[] = [...(r.deathCause === 'fire' ? ['flame' as const] : []), ...ORDER.filter((s) => parts.has(s))].map((sign) => ({ sign, out: true }));
  const men = def.crew.map((_, i) => (all || r.crewHp[i]! <= 0 ? 'out' : r.parts.some((x) => x.kind === 'crew' && x.index === i && x.after < x.before) ? 'hurt' : null));
  for (const how of ['out', 'hurt'] as const) for (const m of men) if (m === how) out.push({ sign: 'man', out: how === 'out' });
  return out;
}
const WORD: Record<HitReport['outcome'], string> = { ricochet: 'Ricochet', nopen: 'Not penetrated', pen: 'Penetrated', kill: 'Destroyed', splash: 'Splash', external: 'Outside hit' };
export function wordOf(r: HitReport): string {
  if (r.outcome === 'kill' && r.deathCause === 'crew') return 'Crew knocked out';
  const through = decisive(r)?.result === 'pen';
  if ((r.spawnProtected && (r.outcome === 'external' || through)) || (r.outcome === 'nopen' && through)) return 'No effect';
  return WORD[r.outcome];
}

const mm = (v: number) => String(Math.round(v));
/** Why a shot failed, in one line; empty for one that did not. */
export function whyOf(r: HitReport, alive: boolean, broke: boolean): string {
  const plate = decisive(r);
  if (r.outcome === 'kill') return '';
  if (r.spawnProtected && (r.outcome === 'external' || plate?.result === 'pen')) return 'Just deployed, cannot be hurt yet';
  if (r.outcome === 'nopen' && plate?.result === 'pen') return alive ? 'Nothing vital in the path' : 'It was already destroyed';
  if (r.outcome === 'ricochet' && plate) return `Too steep: needs ${mm(plate.effectiveMm)} mm, you had ${mm(plate.penMm)}`;
  if (r.outcome === 'nopen' && plate) return `${mm(plate.thicknessMm)} mm at ${mm(plate.angleDeg)}°: needs ${mm(plate.effectiveMm)} mm, you had ${mm(plate.penMm)}`;
  return r.outcome === 'external' && !broke ? 'The armour was not touched' : '';
}

const LINE_REM = 2.8;
export const PLATE_REM = 11.6;
const TILE = 4.6, STEP = 5.3;
export function drawLosses(p: Pen, list: readonly Loss[], x: number, y: number, wide: number, unit: number): void {
  const most = Math.max(1, Math.floor((wide + (STEP - TILE) * unit) / (STEP * unit))), over = list.length > most, shown = over ? list.slice(0, most - 1) : list, t = p.snap(TILE * unit);
  shown.forEach((q, i) => {
    const at = p.snap(x + i * STEP * unit);
    p.rect(at, y, t, t, q.out ? C.red : C.amber);
    drawHarm(p, q.sign, at + t / 2, y + t / 2, 3.2 * unit, C.ink);
  });
  if (over) p.text(`+${list.length - shown.length}`, x + shown.length * STEP * unit + t / 2, y + t * 0.68, (2.4 * unit) / p.k, C.paper, 0, 'head', 0);
}

export class LossPlate implements Listener {
  now: Loss[] | null = null;
  best: HitReport | null = null;
  low = 0;
  private why: string | null = null;
  private last: HitReport | null = null;
  private broke = false;
  private anew = false;

  begin(r: HitReport) {
    this.anew = true;
    if (this.last && (this.last.victimId !== r.victimId || this.last.victimDef !== r.victimDef)) this.clear();
  }
  tell(r: HitReport) {
    if (this.anew) { this.broke = this.anew = false; this.best = null; }
    this.broke ||= r.outcome === 'kill' || r.parts.some((x) => x.killed);
    if (!this.last || r.time >= this.last.time) this.last = r;
    if (!this.best || WEIGHT[r.outcome] >= WEIGHT[this.best.outcome]) this.best = r;
    this.now = this.broke ? lossesOf(getDef(r.victimDef), this.last) : null;
    this.why = null;
  }
  clear() { this.last = this.now = this.best = null; this.broke = false; }

  draw(p: Pen, f: HudFrame, room: Room['loss'] | null = null) {
    const { best } = this, { losses } = f, { scoreboard, escOpen } = store.get();
    this.low = 0;
    if (!losses) { this.clear(); return; }
    if (scoreboard || escOpen || !best) return;
    const { r, c } = p, { under } = losses, unit = room ? room.wide / 26 : r, x = p.snap(under?.x ?? room?.x ?? 3 * r), top = p.snap(under?.low ?? room?.top ?? 3 * r), wide = p.snap(under?.wide ?? room?.wide ?? 38 * r);
    this.why ??= whyOf(best, !!f.session.world.vehicles.get(best.victimId)?.alive, !!this.now?.length);
    c.globalAlpha = losses.shade;
    this.low = this.paint(p, wordOf(best), this.why, this.now ?? [], x, top, wide, unit);
    c.globalAlpha = 1;
  }
  private paint(p: Pen, word: string, why: string, list: readonly Loss[], x: number, top: number, wide: number, unit: number) {
    const size = Math.max(11, 2 * unit) / p.k, rows = why ? p.rows(why, wide - 3.2 * unit, size, 'slim') : [], down = rows.length * LINE_REM, high = ((list.length ? PLATE_REM : 5.4) + down) * unit;
    p.plate(x, top, wide, high, '#0b0f12');
    p.text(word, x + 1.6 * unit, top + 3.7 * unit, (3.2 * unit) / p.k, C.paper, -1, 'head', 0);
    rows.forEach((row, i) => { p.text(row, x + 1.6 * unit, top + (6.6 + i * LINE_REM) * unit, size, C.dim, -1, 'slim', 0); });
    if (list.length) drawLosses(p, list, x + 1.6 * unit, top + (5.4 + down) * unit, wide - 3.2 * unit, unit);
    return top + high;
  }
  rehearse(p: Pen) {
    p.ready = true;
    for (let i = 0; i < 10; i++) { p.c.clearRect(0, 0, 256, 256); p.c.globalAlpha = i ? 1 : 0.5; this.paint(p, 'Word', 'Line', [{ sign: 'man', out: true }, { sign: 'track', out: false }], 0, 0, 240, p.r); }
  }
}
