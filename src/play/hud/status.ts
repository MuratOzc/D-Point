import type { ModuleType } from '../../core/types/armour.ts';
import type { ShellType } from '../../core/types/weapons.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { heliReadout } from '../../battle/air/heli.ts';
import { towedBy } from '../../battle/ground/tow.ts';
import { repairSeconds } from '../../battle/match/actions.ts';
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
export const SHELL_KIND: Record<ShellType, string> = {
  AP: 'solid shot', APHE: 'bursts inside', APCR: 'tungsten core', APDS: 'sabot', APFSDS: 'long rod', HEAT: 'shaped charge', HE: 'high explosive', HESH: 'squash head',
  ATGM: 'guided missile', SAP: 'explosive', HEVT: 'proximity fuse', ROCKET: 'rocket', BOMB: 'bomb', GBU: 'guided bomb', IRAAM: 'heat seeker', NUKE: 'nuclear', MG: 'ball',
};

export const isLow = (left: number, full: number): boolean => left > 0 && full > 1 && left <= Math.max(1, full * 0.2);

const FAST = 3.6;
export class StatusPanel {
  private readonly plan = new PlanView();
  rehearse(p: Pen) { this.plan.rehearse(p.c); }
  draw(p: Pen, f: HudFrame, dpr: number) {
    const v = f.vehicle, def = f.def;
    if (!v || !def) return;
    const { k, r, h, c } = p, air = def.kind === 'air', px = 10 * r, py = h - 11 * r, x = 18.6 * r;
    this.plan.draw(c, def, v.crew, v.modules, v.turretYaw, px, py, 8.4 * r, k, dpr);
    let y = h - 3.4 * r;
    if (def.kind === 'ground') {
      const kmh = String(Math.round((Math.abs(v.trackL + v.trackR) / 2) * FAST)), wide = p.width(kmh, T.t2, 'head');
      p.text(kmh, x, y, T.t2, C.paper, -1, 'head');
      p.text('km/h', x + wide + 7 * k, y, T.t5, C.paper);
      if (f.cruise) this.cruise(p, f.cruise, x + wide + 7 * k + p.width('km/h', T.t5) + 12 * k, y);
      y -= 6.4 * r;
    } else {
      const heli = def.rotor ? heliReadout(v) : null;
      p.text(heli ? (heli.hover ? 'Hovering' : `Power ${Math.round(heli.torque * 100)} %`) : v.throttle > 1 ? (def.thrust.prop ? 'Emergency power' : 'Afterburner') : `Throttle ${Math.round(v.throttle * 100)} %`, x, y, T.t5, C.paper);
      y -= 2.8 * r;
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
    let n = 0;
    for (let i = 0; i < def.modules.length && n < 3; i++) { const word = v.modules[i].hp > 0 ? undefined : LOST[def.modules[i].type]; if (word) { tag(word); n++; } }
  }
}
