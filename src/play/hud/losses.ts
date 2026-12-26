import type { CrewRole, ModuleDef, ModuleType } from '../../core/types/armour.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { RANK as WEIGHT, type Listener } from '../../view/xray/turn.ts';
import { store } from '../store.ts';
import type { HudFrame } from './frame.ts';
import { decisive } from './panels.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import type { Room } from './small.ts';

export interface Tally { down: number; of: number; men: string[]; parts: string[]; }

const CALLED: Record<ModuleType, string> = {
  wing_l: 'Left wing', wing_r: 'Right wing', tail: 'Tail', rotor: 'Main rotor', tail_rotor: 'Tail rotor', controls: 'Controls', ammo: 'Ammunition', engine: 'Engine', breech: 'Gun breech', barrel: 'Gun barrel', transmission: 'Transmission', track_l: 'Left track', track_r: 'Right track', autoloader: 'Autoloader',
  traverse: 'Turret drive', elevation: 'Gun elevation', fuel: 'Fuel tank', launcher: 'Launcher', optics: 'Gun sight', radiator: 'Radiator', radar: 'Radar', gear: 'Landing gear', radio: 'Radio',
};
const RANK = Object.keys(CALLED) as ModuleType[];
const ROLE: Record<CrewRole, string> = { driver: 'Driver', gunner: 'Gunner', loader: 'Loader', commander: 'Commander', radio: 'Radio operator', pilot: 'Pilot', tailgunner: 'Tail gunner' };
const ALL_LOST: readonly (DeathCause | null)[] = ['ammo', 'fuel', 'overpressure', 'nuke'];

function called(m: ModuleDef, def: VehicleDef) {
  if (m.type === 'track_l' || m.type === 'track_r' || (m.type === 'transmission' && m.name === 'Propeller')) return m.name;
  if (m.type === 'radio' && /power unit/.test(m.name)) return 'Power unit';
  if (m.type === 'breech' && def.kind === 'air') return 'Gun';
  if (m.type === 'traverse' && def.kind === 'ground' && def.turret.yawLimit) return 'Gun traverse';
  return CALLED[m.type];
}
export function tally(def: VehicleDef, r: Pick<HitReport, 'crewHp' | 'moduleHp' | 'deathCause'>): Tally {
  const of = def.crew.length, all = ALL_LOST.includes(r.deathCause), out = def.crew.filter((_, i) => all || r.crewHp[i]! <= 0), down = out.length;
  const men = down === of ? [] : out.map((c) => (c.name.split(' ').length > 2 ? ROLE[c.role] : c.name));
  const parts = def.modules.filter((_, i) => r.moduleHp[i] <= 0).sort((a, b) => RANK.indexOf(a.type) - RANK.indexOf(b.type)).map((m) => called(m, def));
  return { down, of, men, parts: [...new Set(parts)] };
}
const LOST: Record<DeathCause, string> = {
  ammo: 'Ammunition blew up', fuel: 'Fuel exploded', fire: 'Burned out', crew: 'The whole crew is out', overpressure: 'Crushed by the blast', nuke: 'Lost to the nuclear strike', crash: 'Crashed', breakup: 'Broke up in the air', bailout: 'The crew left it', drowned: 'Drowned',
};
const WORD: Record<HitReport['outcome'], string> = { ricochet: 'Ricochet', nopen: 'Not penetrated', pen: 'Penetrated', kill: 'Destroyed', splash: 'Splash', external: 'Outside hit' };
export interface Words { word: string; line: string; bad: boolean; }
const mm = (v: number) => String(Math.round(v)), low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function listed(head: string, names: readonly string[], fits: (s: string) => boolean): string {
  for (let n = names.length; n > 0; n--) { const s = `${head}${names.slice(0, n).join(', ')}${n < names.length ? ` +${names.length - n}` : ''}`; if (n === 1 || fits(s)) return s; }
  return head;
}
export function wordsOf(r: HitReport, now: Tally | null, alive: boolean, fits: (s: string) => boolean): Words {
  const word = WORD[r.outcome], pl = decisive(r);
  if (r.outcome === 'kill') return { word, line: r.deathCause ? LOST[r.deathCause] : '', bad: true };
  if (r.spawnProtected && (r.outcome === 'external' || pl?.result === 'pen')) return { word: 'No effect', line: 'It has just deployed and cannot be hurt yet', bad: false };
  if (r.outcome === 'nopen' && pl?.result === 'pen') return { word: 'No effect', line: alive ? 'Nothing vital in the path' : 'It was already destroyed', bad: false };
  if (now?.down) return { word, line: now.parts.length ? listed(`${now.down} of ${now.of} crew out. Broken: `, now.parts.map(low), fits) : listed(`${now.down} of ${now.of} crew out${now.men.length ? ': ' : ''}`, now.men.map(low), fits), bad: true };
  if (now?.parts.length) return { word, line: listed('Broken: ', now.parts.map(low), fits), bad: true };
  if (r.outcome === 'ricochet' && pl) return { word, line: `Too steep: ${mm(pl.effectiveMm)} mm to get through, you had ${mm(pl.penMm)}`, bad: false };
  if (r.outcome === 'nopen' && pl) return { word, line: `${mm(pl.thicknessMm)} mm at ${mm(pl.angleDeg)}°: needs ${mm(pl.effectiveMm)} mm, you had ${mm(pl.penMm)}`, bad: false };
  const hurt = r.parts.filter((x) => x.after < x.before);
  if (hurt.length) return { word, line: 'Damaged, but everything still works', bad: false };
  return { word, line: r.outcome === 'pen' ? 'Nothing vital in the path' : r.outcome === 'external' ? 'The armour was not touched' : '', bad: false };
}

const PAD = 15, ALONE = 416;
export const PLATE_HIGH = 78;
export class LossPlate implements Listener {
  now: Tally | null = null;
  best: HitReport | null = null;
  private last: HitReport | null = null;
  private words: Words | null = null;
  private broke = false;
  private anew = false;
  low = 0;

  begin(r: HitReport) {
    this.anew = true;
    if (this.last && (this.last.victimId !== r.victimId || this.last.victimDef !== r.victimDef)) this.clear();
  }
  tell(r: HitReport) {
    if (this.anew) { this.broke = this.anew = false; this.best = null; }
    this.broke ||= r.outcome === 'kill' || r.parts.some((x) => x.killed);
    if (!this.last || r.time >= this.last.time) this.last = r;
    if (!this.best || WEIGHT[r.outcome] >= WEIGHT[this.best.outcome]) this.best = r;
    this.now = this.broke ? tally(getDef(r.victimDef), this.last) : null;
    this.words = null;
  }
  clear() { this.last = this.now = this.best = this.words = null; this.broke = false; }

  draw(p: Pen, f: HudFrame, room: Room['loss'] | null = null) {
    const { best } = this, { losses } = f, { scoreboard, escOpen } = store.get();
    this.low = 0;
    if (!losses) { this.clear(); return; }
    if (scoreboard || escOpen || !best) return;
    const { k, c } = p, { under } = losses, x = p.snap(room?.x ?? under?.x ?? 26 * k), top = p.snap(room?.top ?? under?.low ?? 26 * k), wide = room?.wide ?? under?.wide ?? ALONE * k;
    this.words ??= wordsOf(best, this.now, !!f.session.world.vehicles.get(best.victimId)?.alive, (s) => p.width(s, 23, 'head') <= wide - 2 * PAD * k);
    c.globalAlpha = losses.shade;
    this.low = this.paint(p, this.words, x, top, p.snap(wide));
    c.globalAlpha = 1;
  }
  private paint(p: Pen, t: Words, x: number, top: number, wide: number) {
    const { k } = p, room = wide - 2 * PAD * k, fit = (s: string, px: number) => px * Math.min(1, room / Math.max(1, p.width(s, px, 'head')));
    p.plate(x, top, wide, PLATE_HIGH * k, C.ink);
    p.text(t.word, x + PAD * k, top + (t.line ? 36 : 50) * k, fit(t.word, 36), C.paper, -1, 'head', 0);
    if (t.line) p.text(t.line, x + PAD * k, top + 63 * k, fit(t.line, 23), t.bad ? C.red : C.dim, -1, 'head', 0);
    return top + PLATE_HIGH * k;
  }
  rehearse(p: Pen) {
    p.ready = true;
    for (let i = 0; i < 10; i++) for (const bad of [true, false]) {
      p.c.clearRect(0, 0, 256, 256);
      p.c.globalAlpha = i ? 1 : 0.5;
      this.paint(p, { word: 'Word', line: 'Line', bad }, 0, 0, 240);
    }
  }
}
