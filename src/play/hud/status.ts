import type { ModuleType } from '../../core/types/armour.ts';
import type { ShellType } from '../../core/types/weapons.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { DAMAGED } from '../../battle/damage/tick.ts';
import { towedBy } from '../../battle/ground/tow.ts';
import { repairSeconds } from '../../battle/match/actions.ts';
import { drawFlight } from './flight.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import { cap, drawBits, hintBits } from './hint.ts';
import { T, type Pen } from './pen.ts';
import { PlanView } from './plan.ts';

const LOST: Partial<Record<ModuleType, string>> = {
  track_l: 'Left track broken', track_r: 'Right track broken', engine: 'Engine dead', transmission: 'Transmission dead', breech: 'Gun out of action', barrel: 'Barrel wrecked',
  traverse: 'Turret drive broken', elevation: 'Gun drive broken', optics: 'Sight broken', radiator: 'Radiator holed', autoloader: 'Autoloader jammed', fuel: 'Fuel tank holed', radar: 'Radar dead',
  wing_l: 'Left wing failing', wing_r: 'Right wing failing', tail: 'Tail failing', controls: 'Controls cut', gear: 'Landing gear gone', launcher: 'Launcher dead', ammo: 'Ammunition rack gone', radio: 'Radio dead', rotor: 'Main rotor gone', tail_rotor: 'Tail rotor gone',
};
const HURT: Partial<Record<ModuleType, string>> = { engine: 'Engine damaged', transmission: 'Transmission damaged', track_l: 'Left track damaged', track_r: 'Right track damaged', radiator: 'Radiator damaged' };
export function troubles(v: Pick<VehicleState, 'modules'>, def: Pick<VehicleDef, 'kind' | 'modules'>): string[] {
  const broken: string[] = [], hurt: string[] = [];
  def.modules.forEach(({ type }, i) => {
    const { hp, max } = v.modules[i], word = hp <= 0 ? LOST[type] : def.kind === 'ground' && hp < max * DAMAGED ? HURT[type] : undefined;
    if (word) (hp <= 0 ? broken : hurt).push(word);
  });
  return [...new Set([...broken, ...hurt])];
}
export const SHELL_KIND: Record<ShellType, string> = {
  AP: 'solid shot', APHE: 'bursts inside', APCR: 'tungsten core', APDS: 'sabot', APFSDS: 'long rod', HEAT: 'shaped charge', HE: 'high explosive', HESH: 'squash head',
  ATGM: 'guided missile', SAP: 'explosive', HEVT: 'proximity fuse', ROCKET: 'rocket', BOMB: 'bomb', GBU: 'guided bomb', IRAAM: 'heat seeker', NUKE: 'nuclear', MG: 'ball',
};

export const isLow = (left: number, full: number): boolean => left > 0 && full > 1 && left <= Math.max(1, full * 0.2);

export const gearWord = (v: VehicleState, def: GroundDef): string => (def.airscrew ? (v.gear < 0 ? 'Pushed' : 'Prop') : v.gear < 0 ? 'Reverse' : v.gear === 0 ? 'Neutral' : `Gear ${v.gear}`);
const FAST = 3.6;
export class StatusPanel {
  private readonly plan = new PlanView();
  rehearse(p: Pen) { this.plan.rehearse(p.c); }
  draw(p: Pen, f: HudFrame, dpr: number) {
    const v = f.vehicle, def = f.def;
    if (!v || !def) return;
    const { k, r, h, c } = p, px = 10 * r, py = h - 11 * r, x = 18.6 * r;
    this.plan.draw(c, def, v.crew, v.modules, v.turretYaw, px, py, 8.4 * r, k, dpr);
    let y = h - 3.4 * r;
    if (def.kind === 'ground') {
      const kmh = String(Math.round((Math.abs(v.trackL + v.trackR) / 2) * FAST)), wide = p.width(kmh, T.t2, 'head');
      p.text(kmh, x, y, T.t2, C.paper, -1, 'head');
      const beside = x + wide + 7 * k, gear = gearWord(v, def);
      p.text('km/h', beside, y, T.t5, C.paper);
      p.text(gear, beside, y - 2.6 * r, T.t5, C.paper);
      if (f.cruise) this.cruise(p, f.cruise, beside + Math.max(p.width('km/h', T.t5), p.width(gear, T.t5)) + 12 * k, y);
      y -= 6.4 * r;
    } else {
      drawFlight(p, f, v, def, { x: 24.6 * r, low: y, round: 5.6 * r, first: 32.4 * r, second: 48.6 * r, row: 3.4 * r, big: 4.8 * r, small: 2.3 * r });
      y = h - 18.6 * r;
    }
    this.told(p, f, v, def, x, y);
  }
  private cruise(p: Pen, step: NonNullable<HudFrame['cruise']>, x: number, y: number) {
    const { k } = p, back = step < 0, n = back ? 1 : 4;
    for (let i = 0; i < n; i++) {
      const d = back ? -1 : 1, a = x + i * 10 * k + (back ? 8 * k : 0);
      p.path.start();
      p.path.move(a, y - 14 * k); p.path.to(a + d * 7 * k, y - 7 * k); p.path.to(a, y);
      p.ink(back || i < step ? C.signal : C.faint, 2.4, 2);
    }
  }
  private told(p: Pen, f: HudFrame, v: VehicleState, def: VehicleDef, x: number, from: number) {
    const { r, k } = p, other = v.tow ? f.session.world.vehicles.get(v.tow.otherId) : towedBy(f.session.world, v), alive = v.crew.reduce((n, s) => n + (s.hp > 0 ? 1 : 0), 0);
    let y = from;
    if (other) { p.text(`${v.tow ? 'Towing' : 'Towed by'} ${other.name}`, x, y, T.t5, C.paper); y -= 3.4 * r; }
    if (def.kind === 'ground' && v.fire <= 0) {
      const busy = v.repair, left = busy.kind === 'repair' ? busy.left : 0, work = repairSeconds({ v, def });
      if (left > 0 || work > 0) { drawBits(p, hintBits(left > 0 ? `Repairing, ${left < 9.95 ? left.toFixed(1) : Math.ceil(left)} s` : `${cap('repair', 'ground')} Repair`), x, y, C.paper); y -= 4 * r; }
    }
    const tag = (text: string) => { p.plate(x, y - 2.5 * r, p.width(text, T.t5) + 2 * r, 3.6 * r, C.amber); p.text(text, x + r, y + 2 * k, T.t5, C.ink, -1, 'text', 0); y -= 4.1 * r; };
    if (alive < def.crew.length && def.crew.length > 1) tag(`Crew ${alive} of ${def.crew.length}`);
    for (const word of troubles(v, def).slice(0, 3)) tag(word);
  }
}
