import type { ModuleType } from '../../core/types/armour.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { HitReport, PartHit } from '../../core/types/hits.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { RANK as WEIGHT, type Listener } from '../../view/xray/turn.ts';
import { store } from '../store.ts';
import type { HudFrame } from './frame.ts';
import { drawHarm, type Harm } from './glyphs.ts';
import { decisive } from './panels.ts';
import { C } from '../../view/colours.ts';
import { BARE, EDGE, type Pen } from './pen.ts';
import type { Room } from './small.ts';
import { told } from '../../words/index.ts';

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

const LOST: readonly [ModuleType, string][] = [
  ['ammo', 'Ammo rack destroyed'], ['engine', 'Engine destroyed'], ['rotor', 'Main rotor destroyed'], ['tail_rotor', 'Tail rotor destroyed'], ['wing_l', 'Wing destroyed'], ['wing_r', 'Wing destroyed'], ['tail', 'Tail destroyed'], ['controls', 'Controls destroyed'],
  ['breech', 'Gun breech destroyed'], ['launcher', 'Launcher destroyed'], ['autoloader', 'Autoloader destroyed'], ['transmission', 'Gearbox destroyed'], ['barrel', 'Gun barrel destroyed'],
];
const LOST_LESS: readonly [ModuleType, string][] = [
  ['track_l', 'Track destroyed'], ['track_r', 'Track destroyed'], ['traverse', 'Turret drive destroyed'], ['elevation', 'Gun elevation destroyed'], ['fuel', 'Fuel tank destroyed'], ['radiator', 'Radiator destroyed'], ['optics', 'Sight destroyed'], ['radar', 'Radar destroyed'], ['gear', 'Landing gear destroyed'], ['radio', 'Radio destroyed'],
];
const DIED: Partial<Record<DeathCause, string>> = { ammo: 'Ammunition blew up', fuel: 'Fuel exploded', fire: 'Burned out', overpressure: 'Crushed by the blast', crash: 'Crashed', breakup: 'Broke up in the air', drowned: 'Drowned', bailout: 'Abandoned' };
/** The worst thing the shots broke: a part that decides the fight, then a man, then the rest. */
export function worstOf(def: VehicleDef, broken: readonly PartHit[]): string {
  const types = new Set(broken.flatMap((x) => (x.kind === 'module' ? [def.modules[x.index].type] : []))), man = broken.find((x) => x.kind === 'crew'), of = (list: readonly [ModuleType, string][]) => list.find(([t]) => types.has(t))?.[1];
  return of(LOST) ?? (man ? `${man.name} knocked out` : of(LOST_LESS) ?? '');
}

const LINE_REM = 2.2, WORD_REM = 2.5;
export const PLATE_REM = 11.6;
const TILE = 4.6, STEP = 5.3;
export function drawLosses(p: Pen, list: readonly Loss[], x: number, y: number, wide: number, unit: number, bare = false): void {
  const step = bare ? 3.6 : STEP, most = Math.max(1, Math.floor((wide + (step - TILE) * unit) / (step * unit))), over = list.length > most, shown = over ? list.slice(0, most - 1) : list, t = p.snap((bare ? 2.6 : TILE) * unit);
  shown.forEach((q, i) => {
    const at = p.snap(x + i * step * unit);
    if (bare) { drawHarm(p, q.sign, at + t / 2, y + t / 2, t, q.out ? C.amber : C.paper, EDGE); return; }
    p.rect(at, y, t, t, q.out ? C.red : C.amber);
    drawHarm(p, q.sign, at + t / 2, y + t / 2, 3.2 * unit, C.ink);
  });
  if (over) p.text(`+${list.length - shown.length}`, x + shown.length * step * unit + t / 2, y + t * 0.76, ((bare ? 2 : 2.4) * unit) / p.k, C.paper, 0, 'head', bare ? BARE : 0);
}

export class LossPlate implements Listener {
  now: Loss[] | null = null;
  best: HitReport | null = null;
  low = 0;
  private why: string | null = null;
  private readonly shots = new Set<number>();
  private broken: PartHit[] = [];
  private last: HitReport | null = null;
  private broke = false;
  private anew = false;

  begin(r: HitReport) {
    this.anew = true;
    if (this.last && (this.last.victimId !== r.victimId || this.last.victimDef !== r.victimDef)) this.clear();
  }
  tell(r: HitReport) {
    if (this.anew) { this.broke = this.anew = false; this.best = null; this.broken = []; this.shots.clear(); }
    this.shots.add(r.id);
    this.broken.push(...r.parts.filter((x) => x.killed));
    this.broke ||= r.outcome === 'kill' || r.parts.some((x) => x.killed);
    if (!this.last || r.time >= this.last.time) this.last = r;
    if (!this.best || WEIGHT[r.outcome] >= WEIGHT[this.best.outcome]) this.best = r;
    this.now = this.broke ? lossesOf(getDef(r.victimDef), this.last) : null;
    this.why = null;
  }
  clear() { this.last = this.now = this.best = null; this.broke = false; this.broken = []; this.shots.clear(); }

  draw(p: Pen, f: HudFrame, paid: ReadonlyMap<number, number>, room: Room['loss'] | null = null) {
    const { best } = this, { losses } = f, { scoreboard, escOpen } = store.get();
    this.low = 0;
    if (!losses) { this.clear(); return; }
    if (scoreboard || escOpen || !best) return;
    const { r, c } = p, { under } = losses, unit = room ? room.wide / 26 : r, x = p.snap(under?.x ?? room?.x ?? p.edge + 3 * r), top = p.snap(under?.low ?? room?.top ?? 3 * r), wide = p.snap(under?.wide ?? room?.wide ?? 38 * r);
    const said = this.say(best, !!f.session.world.vehicles.get(best.victimId)?.alive);
    let points = 0;
    if (best.outcome !== 'kill') for (const id of this.shots) points += paid.get(id) ?? 0;
    c.globalAlpha = losses.shade;
    this.low = this.paint(p, said, points, best.outcome === 'kill' ? [] : this.now ?? [], x, top, wide, unit);
    c.globalAlpha = 1;
  }
  say(best: HitReport, alive: boolean): { word: string; why: string; color: string } {
    if (best.outcome === 'kill') return { word: told(wordOf(best)), why: told(DIED[best.deathCause!] ?? ''), color: C.signal };
    const worst = worstOf(getDef(best.victimDef), this.broken);
    if (worst) return { word: told(worst), why: '', color: C.amber };
    if (best.parts.some((x) => x.after < x.before)) return { word: told('Hit'), why: '', color: C.paper };
    return { word: told(wordOf(best)), why: this.why ??= told(whyOf(best, alive, !!this.now?.length)), color: C.dim };
  }
  private paint(p: Pen, { word, why, color }: { word: string; why: string; color: string }, points: number, list: readonly Loss[], x: number, top: number, wide: number, unit: number) {
    const least = 11 / p.k, room = wide * 1.25, full = Math.max(13 / p.k, (WORD_REM * unit) / p.k), big = Math.max(least, full * Math.min(1, room / p.width(word, full, 'head'))), size = Math.max(least, (1.75 * unit) / p.k), rows = why ? p.rows(why, room, size) : [], ww = p.width(word, big, 'head'), pay = points > 0 ? `+${Math.round(points)}` : '', fits = !pay || ww + unit + p.width(pay, big, 'head') <= room;
    let y = top + 3.6 * unit;
    p.text(word, x, y, big, color, -1, 'head', BARE);
    if (pay) { if (!fits) y += 2.8 * unit; p.text(pay, fits ? x + ww + unit : x, y, big, C.signal, -1, 'head', BARE); }
    for (const row of rows) { y += LINE_REM * unit; p.text(row, x, y, size, C.paper, -1, 'text', BARE); }
    if (list.length) { drawLosses(p, list, x, y + 1.4 * unit, wide, unit, true); y += 4 * unit; }
    return y + unit;
  }
  rehearse(p: Pen) {
    p.ready = true;
    for (let i = 0; i < 10; i++) { p.c.clearRect(0, 0, 256, 256); p.c.globalAlpha = i ? 1 : 0.5; this.paint(p, { word: 'Word', why: 'Line', color: C.amber }, 10, [{ sign: 'man', out: true }, { sign: 'track', out: false }], 0, 0, 240, p.r); }
  }
}
