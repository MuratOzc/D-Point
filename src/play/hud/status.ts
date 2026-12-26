import type { ModuleType } from '../../core/types/armour.ts';
import type { ShellType } from '../../core/types/weapons.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { towedBy } from '../../battle/ground/tow.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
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

export class StatusPanel {
  private readonly plan = new PlanView();
  rehearse(p: Pen) { this.plan.rehearse(p.c); }
  private wide = 0;
  draw(p: Pen, f: HudFrame, dpr: number) {
    const v = f.vehicle, def = f.def;
    if (!v || !def) return;
    const { k, h, c } = p, m = 26 * k, air = def.kind === 'air', reach = (air ? 62 : 58) * k;
    const px = m + 84 * k, py = h - m - 88 * k;
    if (def.kind === 'ground') {
      const f0 = f.camera.matrixWorld.elements, q = v.quat, vx = -f0[8], vz = -f0[10];
      const hx = 2 * (q.x * q.z + q.w * q.y), hz = 1 - 2 * (q.x * q.x + q.y * q.y);
      const rel = Math.atan2(vx, vz) - Math.atan2(hx, hz), r = 92 * k;
      p.path.start();
      p.path.bow(px, py, r, -rel - Math.PI / 2 - 0.36, -rel - Math.PI / 2 + 0.36);
      p.ink(C.dim, 1.5, 2);
      const a = -rel - Math.PI / 2;
      p.line(px + Math.cos(a) * r, py + Math.sin(a) * r, px + Math.cos(a) * (r + 7 * k), py + Math.sin(a) * (r + 7 * k), C.paper, 1.5, 2);
    }
    this.plan.draw(c, def, v.crew, v.modules, v.turretYaw, px, py, reach, k, dpr);
    const ball = air && f.view === 'chase', x = m + 196 * k;
    let y = h - m - (ball ? 106 * k : 0);
    this.wide = 0;
    if (def.kind === 'ground') {
      const kmh = Math.round((Math.abs(v.trackL + v.trackR) / 2) * 3.6);
      p.text(String(kmh), x, y, 42, C.paper, -1, 'head', 3.2);
      const wd = p.width(String(kmh), 42, 'head');
      p.text('km/h', x + wd + 6 * k, y, 14, C.dim);
      p.text(def.airscrew ? (v.gear < 0 ? 'Pushed' : 'Prop') : v.gear < 0 ? 'Reverse' : v.gear === 0 ? 'Neutral' : `Gear ${v.gear}`, x + wd + 6 * k, y - 16 * k, 14, C.dim);
      y -= 46 * k;
      if (f.cruise) { this.cruise(p, f.cruise, x, y); y -= 20 * k; }
      const other = v.tow ? f.session.world.vehicles.get(v.tow.otherId) : towedBy(f.session.world, v);
      if (other) { this.line(p, `${v.tow ? 'Towing' : 'Towed by'} ${other.name}`, x, y); y -= 20 * k; }
    }
    const alive = v.crew.reduce((n, s) => n + (s.hp > 0 ? 1 : 0), 0);
    if (def.crew.length > 1) { if (alive < def.crew.length) this.flag(p, x, y); this.line(p, `Crew ${alive} of ${def.crew.length}`, x, y); y -= 20 * k; }
    const top = this.losses(p, v, def, x, y);
    if (f.view !== 'bombsight' && (f.view !== 'sight' || def.era !== 'ww2')) {
      const left = px - 84 * k, right = Math.max(x + Math.max(this.wide, 82 * k) + 10 * k, ball ? 326 * k : 0);
      p.back(left, py - 98 * k, x - 20 * k - left, h - m + 9 * k - (py - 98 * k));
      p.back(x - 16 * k, top - 6 * k, right - x + 16 * k, h - m + 9 * k - top + 6 * k);
    }
  }
  private cruise(p: Pen, step: NonNullable<HudFrame['cruise']>, x: number, y: number) {
    const { k } = p, back = step < 0, n = back ? 1 : 4, text = back ? 'Holding reverse' : step === 4 ? 'Holding full speed' : 'Holding speed', at = x + p.width(text, 14) + 9 * k;
    this.line(p, text, x, y);
    for (let i = 0; i < n; i++) {
      const q = at + i * 8 * k, d = back ? -1 : 1, a = q + (back ? 6 * k : 0);
      p.path.start();
      p.path.move(a, y - 10 * k); p.path.to(a + d * 6 * k, y - 5 * k); p.path.to(a, y);
      p.ink(back || i < step ? C.signal : C.faint, 2.2, 2);
    }
    this.wide = Math.max(this.wide, at - x + n * 8 * k);
  }
  private line(p: Pen, text: string, x: number, y: number) {
    p.text(text, x, y, 14, C.paper);
    this.wide = Math.max(this.wide, p.width(text, 14));
  }
  private losses(p: Pen, v: VehicleState, def: VehicleDef, x: number, y: number) {
    const k = p.k;
    let n = 0;
    if (v.fire > 0) { this.flag(p, x, y); this.line(p, 'On fire', x, y); y -= 20 * k; }
    for (let i = 0; i < def.modules.length && n < (def.kind === 'air' ? 3 : 4); i++) {
      const s = v.modules[i], d = def.modules[i];
      if (s.hp > 0) continue;
      const t = LOST[d.type];
      if (!t) continue;
      this.flag(p, x, y);
      this.line(p, t, x, y);
      y -= 20 * k;
      n++;
    }
    return y;
  }
  private flag(p: Pen, x: number, y: number) {
    const k = p.k;
    p.rect(x - 11 * k, y - 13 * k, 6 * k, 17 * k, C.halo);
    p.rect(x - 10 * k, y - 12 * k, 4 * k, 15 * k, C.red);
  }
}
