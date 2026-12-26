import { DEG, clamp, compass } from '../../core/math.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { stallNow } from '../../battle/air/index.ts';
import { heliReadout } from '../../battle/air/heli.ts';
import { flapStrain } from '../../battle/air/flaps.ts';
import { windDrift, type Drift } from './drift.ts';
import type { HudFrame } from './frame.ts';
import { BAR_HIGH } from './bar.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';
import { keyLabel } from '../input/keys.ts';

const at = spot(), bt = spot();
const DRIFT_EVERY_S = 0.2;
const nose = { x: 0, y: 0, z: 1 };
const att = { pitch: 0, roll: 0 };
const thousands = (n: number) => (n >= 1000 ? `${Math.floor(n / 1000)} ${String(n % 1000).padStart(3, '0')}` : String(n));

function readAttitude(v: VehicleState) {
  const q = v.quat;
  nose.x = 2 * (q.x * q.z + q.w * q.y);
  nose.y = 2 * (q.y * q.z - q.w * q.x);
  nose.z = 1 - 2 * (q.x * q.x + q.y * q.y);
  att.pitch = Math.asin(clamp(nose.y, -1, 1));
  att.roll = Math.atan2(2 * (q.x * q.y + q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z));
}

export class AirHud {
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private blink = 0;
  private drift: Drift | null = null;
  private driftAt = 0;

  draw(p: Pen, f: HudFrame, landing: boolean) {
    const v = f.vehicle!, def = f.def as AirDef, agl = v.pos.y - f.session.map.height(v.pos.x, v.pos.z);
    readAttitude(v);
    this.blink += f.dt;
    const glass = f.view === 'cockpit' && def.era === 'modern', col = glass ? C.phosphor : p.mark;
    if (glass) this.collimated(p, f, v, def, agl);
    else {
      this.columns(p, f, v, def, agl);
      headingTape(p, compass(nose), p.w / 2, 104 * p.k, 150 * p.k, C.paper, 'text');
      p.back(p.w / 2 - 160 * p.k, 80 * p.k, 320 * p.k, 43 * p.k);
      if (f.view === 'cockpit') this.reflector(p, f);
      else { this.gunMark(p, f); this.horizon(p); }
    }
    if (!landing) this.weaponCue(p, f, v, def, col);
    this.lock(p, f, v, def, col);
    this.steer(p, f, col);
    this.warnings(p, f, v, def, agl, landing);
  }
  drawAway(p: Pen, f: HudFrame) {
    const v = f.vehicle!, def = f.def as AirDef;
    this.blink += f.dt;
    this.warnings(p, f, v, def, v.pos.y - f.session.map.height(v.pos.x, v.pos.z), false);
  }
  private steer(p: Pen, f: HudFrame, col: string) {
    if (!f.aim.visible) return;
    const { k, c } = p, { x, y } = f.aim, r = 15 * k;
    c.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * (Math.PI / 2); c.moveTo(x + Math.cos(a - 0.5) * r, y + Math.sin(a - 0.5) * r); c.arc(x, y, r, a - 0.5, a + 0.5); }
    p.ink(col, 1.6, 2.2);
  }
  private gunMark(p: Pen, f: HudFrame) {
    const g = f.pipper ?? f.bore;
    if (!g.visible) return;
    const { k, c } = p, { x, y } = g;
    c.beginPath();
    c.moveTo(x - 20 * k, y); c.lineTo(x - 7 * k, y);
    c.moveTo(x + 7 * k, y); c.lineTo(x + 20 * k, y);
    c.moveTo(x, y - 7 * k); c.lineTo(x, y - 14 * k);
    p.ink(p.mark, 2, 2.2);
    c.beginPath();
    c.arc(x, y, 1.7 * k, 0, 7);
    c.fillStyle = p.mark;
    c.fill();
  }
  private reflector(p: Pen, f: HudFrame) {
    const o = f.pipper ?? f.bore;
    if (!o.visible) return;
    const { k, c } = p, { x, y } = o, r = Math.max(70 * f.pxPerMrad, 30 * k), g = r * 1.35;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.moveTo(x - g, y); c.lineTo(x - r * 0.72, y);
    c.moveTo(x + g, y); c.lineTo(x + r * 0.72, y);
    c.moveTo(x, y + g); c.lineTo(x, y + r * 0.72);
    p.ink(C.amber, 1.8, 1.2);
    c.beginPath();
    c.arc(x, y, 2 * k, 0, 7);
    c.fillStyle = C.amber;
    c.fill();
  }
  private columns(p: Pen, f: HudFrame, v: VehicleState, def: AirDef, agl: number) {
    const { k, w, h } = p, off = Math.min(330 * k, w * 0.26), y = h * 0.47, l = w / 2 - off, r = w / 2 + off, kmh = Math.round((def.rotor ? Math.hypot(v.vel.x, v.vel.z) : v.vel.length()) * 3.6);
    p.text(thousands(kmh), l, y, 36, kmh > def.vne * 3.6 * 0.93 ? C.red : C.paper, 1, 'head', 3.2);
    p.text('km/h', l + 7 * k, y, 14, C.dim);
    if (def.rotor) this.rotorLines(p, v, l, y);
    else {
      p.text(v.throttle > 1 ? (def.thrust.prop ? 'Emergency power' : 'Afterburner') : `Throttle ${Math.round(v.throttle * 100)} %`, l, y + 22 * k, 15, C.paper, 1);
      p.text(`${v.gLoad.toFixed(1)} g`, l, y + 42 * k, 15, v.gLoad > def.gLimit[1] * 0.9 || v.gLoad < def.gLimit[0] * 0.9 ? C.red : C.paper, 1);
    }
    const alt = thousands(Math.max(0, Math.round((v.pos.y - f.session.map.waterLevel) / 10) * 10));
    p.text(alt, r, y, 36, C.paper, -1, 'head', 3.2);
    p.text('m', r + p.width(alt, 36, 'head') + 7 * k, y, 14, C.dim);
    const climb = Math.round(v.vel.y);
    p.text(climb === 0 ? 'Level' : `${climb > 0 ? 'Climbing' : 'Sinking'} ${Math.abs(climb)} m/s`, r, y + 22 * k, 15, C.paper);
    if (agl < 500) p.text(`${Math.max(0, Math.round(def.rotor ? agl - def.gearHeight : agl))} m above ground`, r, y + 42 * k, 15, C.paper);
    p.back(l - 122 * k, y - 32 * k, 168 * k, 82 * k);
    p.back(r - 10 * k, y - 32 * k, 176 * k, (agl < 500 ? 82 : 62) * k);
  }
  private rotorLines(p: Pen, v: VehicleState, l: number, y: number) {
    const { k } = p, r = heliReadout(v), turns = Math.round(r.turns * 100);
    p.text(`Power ${Math.round(r.torque * 100)} %`, l, y + 22 * k, 15, r.torque > 0.985 ? C.amber : C.paper, 1);
    p.text(r.hover ? 'Hover on' : `Rotor ${turns} %`, l, y + 42 * k, 15, turns < 88 && !v.grounded ? C.red : r.hover ? C.signal : C.paper, 1);
  }
  private horizon(p: Pen) {
    const { k, h, c } = p, x = 268 * k, y = h - 78 * k, r = 46 * k, deg = 0.85 * k;
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fillStyle = 'rgba(12,16,14,.5)';
    c.fill();
    c.clip();
    c.translate(x, y);
    c.rotate(-att.roll);
    const o = clamp((att.pitch / DEG) * deg, -r * 0.86, r * 0.86);
    c.fillStyle = 'rgba(240,234,219,.26)';
    c.fillRect(-r * 1.5, o, r * 3, r * 3);
    c.fillStyle = C.paper;
    c.fillRect(-r * 1.5, o - 0.75 * k, r * 3, 1.5 * k);
    for (const d of [-20, 20]) c.fillRect(-10 * k, o + d * deg, 20 * k, k);
    c.restore();
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    p.ink(C.dim, 1.4, 1.6);
    c.beginPath();
    c.moveTo(x - 22 * k, y); c.lineTo(x - 7 * k, y); c.lineTo(x, y + 6 * k); c.lineTo(x + 7 * k, y); c.lineTo(x + 22 * k, y);
    p.ink(C.paper, 2.2, 2);
  }
  private weaponCue(p: Pen, f: HudFrame, v: VehicleState, def: AirDef, col: string) {
    const wd = def.weapons[v.activeWeapon];
    if (!wd || !f.ccip || v.grounded || v.weapons[v.activeWeapon].ammo.every((n) => n <= 0)) return;
    const { k, c, h, w } = p, bomb = wd.kind === 'bombs' || wd.kind === 'nuke', { x, y } = f.ccip, bx = f.bore.x, by = f.bore.y, off = !f.ccip.visible || y > h - BAR_HIGH * k;
    const ty = off ? h - (BAR_HIGH + 6) * k : y, t = off && y !== by ? (ty - by) / (y - by) : 1, tx = clamp(bx + (x - bx) * t, 40 * k, w - 40 * k), r = 15 * k, len = Math.hypot(tx - bx, ty - by);
    if (bomb && f.bore.visible && len > r + 26 * k) {
      const ux = (tx - bx) / len, uy = (ty - by) / len, from = off ? Math.max(22 * k, len - 46 * k) : 22 * k, to = off ? 0 : r;
      p.line(bx + ux * from, by + uy * from, tx - ux * to, ty - uy * to, col, 1.6, 2);
    }
    if (off) {
      if (bomb) { c.beginPath(); c.moveTo(tx - 8 * k, ty); c.lineTo(tx, ty + 8 * k); c.lineTo(tx + 8 * k, ty); p.ink(col, 2, 2); }
      return;
    }
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    if (bomb) { c.moveTo(x - r - 9 * k, y); c.lineTo(x - r, y); c.moveTo(x + r, y); c.lineTo(x + r + 9 * k, y); }
    p.ink(col, 1.8, 2.2);
    p.rect(x - 2.4 * k, y - 2.4 * k, 4.8 * k, 4.8 * k, col === C.etch ? C.rim : C.halo);
    p.rect(x - 1.6 * k, y - 1.6 * k, 3.2 * k, 3.2 * k, col);
    if (wd.kind === 'bombs' && def.era === 'ww2') this.blown(p, f, v, wd, r);
  }
  /** Only the computers of modern aircraft and the bombsight know the wind; adding it there would count it twice. */
  private blown(p: Pen, f: HudFrame, v: VehicleState, wd: WeaponDef, r: number) {
    const { k, c, w, h } = p, map = f.session.map, { x, y } = f.ccip!, shell = wd.ammo[0].shell;
    if (!this.drift || this.blink - this.driftAt > DRIFT_EVERY_S) {
      this.driftAt = this.blink;
      const flat = Math.max(map.height(v.pos.x, v.pos.z), map.waterLevel), first = windDrift(shell, v.vel, Math.max(1, v.pos.y - flat), f.session.world.weather.wind);
      const ground = Math.max(map.height(v.pos.x + first.hitX, v.pos.z + first.hitZ), map.waterLevel);
      this.drift = windDrift(shell, v.vel, Math.max(1, v.pos.y - ground), f.session.world.weather.wind);
    }
    const d = this.drift, m = Math.hypot(d.x, d.z), gx = v.pos.x + d.hitX, gz = v.pos.z + d.hitZ, gy = Math.max(map.height(gx, gz), map.waterLevel);
    toScreen(f.camera, w, h, gx, gy, gz, at);
    toScreen(f.camera, w, h, gx + d.x, gy, gz + d.z, bt);
    const dx = bt.x - at.x, dy = bt.y - at.y, len = Math.hypot(dx, dy), q = 6 * k;
    if (at.depth < 1 || bt.depth < 1 || m < 3 || len < 5 * k) return;
    const ex = x + dx, ey = y + dy, left = dx < 0;
    if (len > r + q) p.line(x + (dx / len) * r, y + (dy / len) * r, ex - (dx / len) * q, ey - (dy / len) * q, C.amber, 1.2, 1.8);
    c.beginPath();
    c.moveTo(ex, ey - q); c.lineTo(ex + q, ey); c.lineTo(ex, ey + q); c.lineTo(ex - q, ey); c.closePath();
    p.ink(C.amber, 1.8, 2);
    p.text(`Wind ${Math.round(m)} m`, (left ? Math.min(ex - q, x - r - 9 * k) : Math.max(ex + q, x + r + 9 * k)) + (left ? -7 : 7) * k, ey + 5 * k, 14, C.amber, left ? 1 : -1);
  }
  private lock(p: Pen, f: HudFrame, v: VehicleState, def: AirDef, col: string) {
    const { k, c, w, h } = p, wd = def.weapons[v.activeWeapon], seeker = wd?.kind === 'aam' ? wd.ammo[0]?.shell.guidance?.seekerDeg : undefined;
    if (seeker && f.bore.visible) {
      c.setLineDash([4 * k, 7 * k]);
      p.arc(f.bore.x, f.bore.y, Math.min(Math.tan(seeker * DEG) * 1000 * f.pxPerMrad, h * 0.33), 0, 7, col, 1.3, 1.6);
      c.setLineDash([]);
    }
    if (f.lead) {
      p.arc(f.lead.x, f.lead.y, 11 * k, 0, 7, C.signal, 2);
      p.rect(f.lead.x - 1.6 * k, f.lead.y - 1.6 * k, 3.2 * k, 3.2 * k, C.signal);
    }
    const l = v.lock, t = l ? f.session.world.vehicles.get(l.targetId) : undefined;
    if (!l || !t) return;
    toScreen(f.camera, w, h, t.pos.x, t.pos.y, t.pos.z, at);
    if (at.depth < 0) return;
    const done = l.progress >= 1, r = (44 - 24 * clamp(l.progress, 0, 1)) * k, a = 8 * k;
    c.beginPath();
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = at.x + sx * r, y = at.y + sy * r;
      c.moveTo(x - sx * a, y);
      c.lineTo(x, y);
      c.lineTo(x, y - sy * a);
    }
    p.ink(done ? C.signal : col, done ? 2.6 : 1.8, 2.2);
    const glass = f.view === 'cockpit' && def.era === 'modern';
    p.text(done ? `Locked, ${keyLabel('drop', 'air')} to launch` : 'Locking', glass ? f.bore.x : at.x, glass ? f.bore.y + 176 * k : at.y + r + 20 * k, 15, done ? C.signal : col, 0);
  }
  private warnings(p: Pen, f: HudFrame, v: VehicleState, def: AirDef, agl: number, landing: boolean) {
    const { k, w, h } = p, sp = v.vel.length(), map = f.session.map;
    let y = h * 0.34, n = 0;
    const say = (s: string) => { if (n++ < 2 && (this.still || this.blink % 0.5 < 0.36)) p.text(s, w / 2, y, 32, C.red, 0, 'head', 4); y += 32 * k; };
    let missile = false;
    for (const s of f.session.world.shells.values()) if (s.targetId === v.id && s.def.guidance) { missile = true; break; }
    if (missile) say(v.flares > 0 ? `Missile: ${keyLabel('flares', 'air')} for flares` : 'Missile: turn hard');
    if (def.rotor) {
      const r = heliReadout(v);
      if (agl > def.gearHeight + 1.5 && r.turns < 0.8) say('Rotor too slow');
      else if (r.gliding) say('Engines out: ring level, let it glide');
      else if (r.ring > 0.45) say('Falling in your own wind: fly ahead');
    }
    let ground = false;
    for (let t = 1; t <= 5 && !v.gearDown; t += 2) if (v.pos.y + v.vel.y * t < map.height(v.pos.x + v.vel.x * t, v.pos.z + v.vel.z * t) + 4) ground = true;
    if (ground && agl > 3) say('Pull up');
    if (flapStrain(v, def) > 0.93) say(`Too fast for the flaps: ${keyLabel('flaps', 'air')}`);
    if (!landing && !def.rotor && agl > 6 && (sp < stallNow(v, def) * 1.08 || Math.abs(v.aoa) > (def.aero.clMax / def.aero.clAlpha) * 1.12)) say('Stall: nose down');
    if (sp > def.vne * 0.93) say('Too fast: airframe will break');
    if (Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) > map.airHalf * 0.94) say('Turn back to the battle');
  }
  private collimated(p: Pen, f: HudFrame, v: VehicleState, def: AirDef, agl: number) {
    const { k, c, w, h } = p, cam = f.camera, o = cam.position, bx = f.bore.x, by = f.bore.y, col = C.phosphor, bw = 252 * k, bh = 218 * k;
    if (bx < -bw || bx > w + bw || by < -bh || by > h + bh) return;
    c.save();
    c.beginPath();
    c.roundRect(bx - bw, by - bh * 0.92, bw * 2, bh * 2, 46 * k);
    c.fillStyle = `rgba(12,20,16,${(p.veil * 0.72).toFixed(2)})`;
    c.fill();
    c.fillStyle = 'rgba(120,190,130,.045)';
    c.fill();
    c.clip();
    const az = Math.atan2(nose.x, nose.z), far = 4000, first = Math.round(att.pitch / DEG / 5) * 5;
    for (let d = first - 15; d <= first + 15; d += 5) {
      if (d < -85 || d > 85) continue;
      const e = d * DEG, half = (d === 0 ? 9 : 3.6) * DEG, gap = 1.5 * DEG, y = o.y + Math.sin(e) * far, ce = Math.cos(e) * far;
      for (const s of [-1, 1]) {
        toScreen(cam, w, h, o.x + Math.sin(az + s * gap) * ce, y, o.z + Math.cos(az + s * gap) * ce, at);
        toScreen(cam, w, h, o.x + Math.sin(az + s * half) * ce, y, o.z + Math.cos(az + s * half) * ce, bt);
        if (at.depth < 0 || bt.depth < 0 || Math.min(at.y, bt.y) < by - 136 * k || Math.max(at.y, bt.y) > by + 164 * k) continue;
        c.beginPath();
        if (d < 0) c.setLineDash([7 * k, 5 * k]);
        c.moveTo(at.x, at.y);
        c.lineTo(bt.x, bt.y);
        p.ink(col, 1.5, 1);
        c.setLineDash([]);
        if (d !== 0) p.text(String(Math.abs(d)), bt.x + (bt.x > at.x ? 5 : -5) * k, bt.y + 4 * k, 13, col, bt.x > at.x ? -1 : 1, 'dial', 1);
      }
    }
    c.beginPath();
    c.moveTo(bx - 11 * k, by); c.lineTo(bx - 4 * k, by);
    c.moveTo(bx + 4 * k, by); c.lineTo(bx + 11 * k, by);
    c.moveTo(bx, by - 11 * k); c.lineTo(bx, by - 4 * k);
    c.moveTo(bx, by + 4 * k); c.lineTo(bx, by + 11 * k);
    p.ink(col, 1.6, 1);
    const sp = v.vel.length();
    if (sp > 5) {
      toScreen(cam, w, h, o.x + (v.vel.x / sp) * far, o.y + (v.vel.y / sp) * far, o.z + (v.vel.z / sp) * far, at);
      if (at.depth > 0) {
        const r = 7 * k;
        c.beginPath();
        c.arc(at.x, at.y, r, 0, 7);
        c.moveTo(at.x - r, at.y); c.lineTo(at.x - r * 2.3, at.y);
        c.moveTo(at.x + r, at.y); c.lineTo(at.x + r * 2.3, at.y);
        c.moveTo(at.x, at.y - r); c.lineTo(at.x, at.y - r * 1.9);
        p.ink(col, 1.6, 1);
      }
    }
    if (f.pipper) {
      const { x, y } = f.pipper, r = 17 * k;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      for (let i = 0; i < 4; i++) { const s = Math.sin(i * Math.PI / 2), q = Math.cos(i * Math.PI / 2); c.moveTo(x + s * r, y + q * r); c.lineTo(x + s * r * 1.35, y + q * r * 1.35); }
      p.ink(col, 1.6, 1);
      p.rect(x - 1.5 * k, y - 1.5 * k, 3 * k, 3 * k, col);
    }
    const lx = bx - 150 * k, rx = bx + 150 * k, wd = def.weapons[v.activeWeapon];
    this.tape(p, Math.round(sp * 3.6), 50, lx, by, -1, col);
    this.tape(p, Math.round(v.pos.y - f.session.map.waterLevel), 100, rx, by, 1, col);
    p.text(`G ${v.gLoad.toFixed(1)}`, lx - 62 * k, by + 104 * k, 14, col, -1, 'dial', 1);
    p.text(def.rotor ? `NR ${Math.round(v.rpm * 100)}` : `M ${(sp / 340).toFixed(2)}`, lx - 62 * k, by + 122 * k, 14, col, -1, 'dial', 1);
    p.text(def.rotor ? `TQ ${Math.round(heliReadout(v).torque * 100)}` : v.throttle > 1 ? 'AB' : `${Math.round(v.throttle * 100)} %`, lx - 62 * k, by + 140 * k, 14, col, -1, 'dial', 1);
    if (agl < 1500) p.text(`R ${Math.max(0, Math.round(agl))}`, rx + 62 * k, by + 104 * k, 14, col, 1, 'dial', 1);
    if (wd) {
      let cnt = 0;
      for (const q of v.weapons[v.activeWeapon].ammo) cnt += q;
      p.text(`${(wd.ammo[0]?.shell.name ?? wd.name).replace(/( [A-Za-z]{4,})+$/, '')}  ${cnt}`, rx + 62 * k, by + 140 * k, 14, col, 1, 'dial', 1);
    }
    headingTape(p, compass(nose), bx, by - 158 * k, 96 * k, col, 'dial');
    p.restore();
  }
  private tape(p: Pen, value: number, step: number, x: number, y: number, side: number, col: string) {
    const { k, c } = p, minor = step / 5, per = (15 * k) / minor, reach = 78 * k, lo = Math.max(0, Math.ceil((value - reach / per) / minor) * minor), hi = value + reach / per;
    c.save();
    p.clip(side < 0 ? x - 70 * k : x - 2 * k, y - reach, 72 * k, reach * 2);
    c.beginPath();
    for (let q = lo; q <= hi; q += minor) { const yy = y + (value - q) * per; c.moveTo(x, yy); c.lineTo(x + side * (q % step === 0 ? 11 : 6) * k, yy); }
    p.ink(col, 1.3, 1);
    for (let q = Math.ceil(lo / step) * step; q <= hi; q += step) if (Math.abs(q - value) * per > 17 * k) p.text(String(q), x + side * 15 * k, y + (value - q) * per + 5 * k, 13, col, -side, 'dial', 1);
    p.restore();
    c.beginPath();
    c.moveTo(x + side * 2 * k, y);
    c.lineTo(x + side * 11 * k, y - 12 * k);
    c.lineTo(x + side * 66 * k, y - 12 * k);
    c.lineTo(x + side * 66 * k, y + 12 * k);
    c.lineTo(x + side * 11 * k, y + 12 * k);
    c.closePath();
    c.fillStyle = 'rgba(12,20,14,.55)';
    c.fill();
    p.ink(col, 1.4, 0);
    p.text(String(value), x + side * (side < 0 ? 13 : 61) * k, y + 5.5 * k, 16, col, 1, 'dial', 0);
  }
}
const POINTS: Record<number, string> = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
export function headingTape(p: Pen, hdg: number, x: number, y: number, half: number, col: string, face: 'text' | 'dial'): void {
  const { k, c } = p, per = half / 32, lo = Math.ceil((hdg - 32) / 5) * 5;
  c.beginPath();
  for (let d = lo; d <= hdg + 32; d += 5) { const xx = x + (d - hdg) * per; c.moveTo(xx, y); c.lineTo(xx, y + (d % 10 === 0 ? 7 : 4) * k); }
  p.ink(col, 1.3, 1.6);
  for (let d = Math.ceil(lo / 30) * 30; d <= hdg + 32; d += 30) {
    const n = (d + 360) % 360, xx = x + (d - hdg) * per;
    if (Math.abs(xx - x) > 26 * k) p.text(POINTS[n] ?? String(n).padStart(3, '0'), xx, y - 5 * k, 13, col, 0, face, 2);
  }
  p.text(String(Math.round(hdg) % 360).padStart(3, '0'), x, y - 6 * k, 18, col, 0, face === 'dial' ? 'dial' : 'head', 2.4);
  c.beginPath();
  c.moveTo(x - 5 * k, y + 15 * k); c.lineTo(x, y + 8 * k); c.lineTo(x + 5 * k, y + 15 * k);
  p.ink(col, 1.6, 1.6);
}
