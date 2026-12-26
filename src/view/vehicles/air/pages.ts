import type { BattleMap } from '../../../world/types.ts';
import type { WorldState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import { heliReadout } from '../../../battle/air/heli.ts';
import type { Readings } from './dials.ts';

export type PageKind = 'situation' | 'stores' | 'engine' | 'flight' | 'systems' | 'steer' | 'warner' | 'map' | 'hover';
export interface PageSpec { kind: PageKind; tone: string; metric: boolean; range?: number; }
export const around: { world: WorldState | null; map: BattleMap | null; told: { notes: readonly { x: number; z: number; foe?: object }[]; nuke: { vehicleId: number | null } | null } | null } = { world: null, map: null, told: null };

export const SCREEN_GRID = 2;
const CELL = 512, DIAL = "'HD Dial', 'Consolas', monospace", TAU = Math.PI * 2, DEG = 180 / Math.PI;
type Ctx = CanvasRenderingContext2D;
const FOE = '#ff5a48', FRIEND = '#5fc8ff', WARN = '#ffcf4a', PALE = '#e4ece6';

const print = (c: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') => {
  c.font = `700 ${size}px ${DIAL}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(s, x, y);
};
const path = (c: Ctx, color: string, width: number, pts: number[], close = false) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) if (i) c.lineTo(pts[i], pts[i + 1]); else c.moveTo(pts[i], pts[i + 1]);
  if (close) c.closePath();
  c.stroke();
};
const speedOf = (r: Readings, p: PageSpec) => String(Math.round(r.speed * (p.metric ? 3.6 : 1.94384)));
const heightOf = (r: Readings, p: PageSpec) => String(Math.round((r.alt * (p.metric ? 1 : 3.28084)) / 10) * 10);
const bearing = (r: Readings) => String(Math.round(r.heading) % 360).padStart(3, '0');
const plane = (c: Ctx, color: string, k: number) => path(c, color, 5, [0, -30 * k, 0, 30 * k, 0, -4 * k, -24 * k, 8 * k, 0, -4 * k, 24 * k, 8 * k, 0, -4 * k, 0, 26 * k, -11 * k, 31 * k, 0, 26 * k, 11 * k, 31 * k]);

function situation(c: Ctx, r: Readings, p: PageSpec) {
  const { s } = r, w = around.world, range = p.range ?? 4000, k = 330 / range, h = (r.heading / DEG), cs = Math.cos(h), sn = Math.sin(h);
  const to = (x: number, z: number): [number, number] => { const dx = x - s.pos.x, dz = z - s.pos.z; return [(dx * cs + dz * sn) * k, (-dx * sn + dz * cs) * k]; };
  c.save();
  c.translate(256, 330);
  c.strokeStyle = p.tone;
  c.globalAlpha = 0.45;
  c.lineWidth = 2;
  for (const f of [0.5, 1]) { c.beginPath(); c.arc(0, 0, 330 * f * 0.94, 0, TAU); c.stroke(); }
  c.globalAlpha = 1;
  for (let d = 0; d < 360; d += 30) {
    const a = d / DEG - h, x = Math.sin(a), y = -Math.cos(a);
    path(c, p.tone, 3, [x * 292, y * 292, x * 310, y * 310]);
    if (d % 90 === 0) print(c, 'NESW'[d / 90], x * 268, y * 268, 26, p.tone, 'center');
  }
  const own = around.map?.spawns[s.team], field = r.def.rotor ? own?.ground[0] : own?.airfield;
  if (field) { const [x, y] = to(field.x, field.z); c.fillStyle = FRIEND; c.fillRect(x - 4, y - 16, 8, 32); path(c, FRIEND, 3, [x - 16, y, x + 16, y]); }
  for (const z of w?.zones ?? []) { const [x, y] = to(z.x, z.z); c.strokeStyle = z.owner === null ? PALE : z.owner === s.team ? FRIEND : FOE; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 17, 0, TAU); c.stroke(); print(c, z.id, x, y + 1, 22, c.strokeStyle, 'center'); }
  for (const n of around.told?.notes ?? []) if (n.foe) { const [x, y] = to(n.x, n.z); if (Math.hypot(x, y) < 420) path(c, FOE, 4, [x - 8, y - 14, x, y, x + 8, y - 14]); }
  for (const v of w?.vehicles.values() ?? []) {
    if (v.id === s.id || !v.alive || (v.team !== s.team && v.id !== around.told?.nuke?.vehicleId)) continue;
    const [x, y] = to(v.pos.x, v.pos.z), col = v.team === s.team ? FRIEND : FOE;
    if (Math.hypot(x, y) > 420) continue;
    if (getDef(v.defId).kind === 'air') { const l = Math.hypot(v.vel.x, v.vel.z) || 1, ux = (v.vel.x * cs + v.vel.z * sn) / l, uy = (-v.vel.x * sn + v.vel.z * cs) / l; path(c, col, 4, [x + ux * 16, y + uy * 16, x - ux * 9 - uy * 10, y - uy * 9 + ux * 10, x - ux * 9 + uy * 10, y - uy * 9 - ux * 10], true); }
    else { c.fillStyle = col; c.fillRect(x - 6, y - 6, 12, 12); }
  }
  plane(c, PALE, 0.8);
  c.restore();
  c.fillStyle = '#020604';
  c.fillRect(196, 8, 120, 44);
  path(c, p.tone, 3, [196, 8, 316, 8, 316, 52, 196, 52], true);
  print(c, bearing(r), 256, 31, 32, PALE, 'center');
  print(c, p.metric ? `${range / 1000} км` : `${range / 1000} KM`, 18, 34, 24, p.tone);
}
function stores(c: Ctx, r: Readings, p: PageSpec) {
  const { s, def } = r;
  print(c, p.metric ? 'ОРУЖИЕ' : 'STORES', 256, 34, 28, p.tone, 'center');
  c.save();
  c.translate(256, 150);
  c.globalAlpha = 0.55;
  plane(c, p.tone, 2.6);
  c.restore();
  let y = 268;
  def.weapons.forEach((w, i) => {
    let n = 0;
    for (const q of s.weapons?.[i]?.ammo ?? []) n += q;
    if (!w.ammo[0]?.count) return;
    const on = i === s.activeWeapon, col = n === 0 ? '#5a6a60' : on ? PALE : p.tone;
    if (on) path(c, PALE, 3, [20, y - 20, 492, y - 20, 492, y + 20, 20, y + 20], true);
    print(c, w.name.replace(/^\d+ mm /, ''), 34, y + 1, w.name.length > 16 ? 23 : 27, col);
    print(c, String(n), 478, y + 1, 32, n === 0 ? FOE : col, 'right');
    y += 46;
  });
  if (def.flares) print(c, `${p.metric ? 'ЛТЦ' : 'FLARE'} ${s.flares}`, 494, 34, 24, s.flares ? p.tone : FOE, 'right');
}
function engine(c: Ctx, r: Readings, p: PageSpec) {
  const n = r.def.engines.length, cells: [string, number, string, number][] = [];
  const worn = r.def.modules.filter((m) => m.type === 'engine').map((m) => { const q = r.s.modules[r.def.modules.indexOf(m)]; return q && q.max > 0 ? q.hp / q.max : 1; });
  for (let i = 0; i < n; i++) { const hp = worn[i] ?? worn[0] ?? 1, k = hp > 0 ? r.rpm * (0.8 + 0.2 * Math.min(1, hp * 1.6)) : 0; cells.push([String(i + 1), k, String(Math.round(k * 100)), k > 0 ? 260 + k * 540 : 40]); }
  print(c, 'ENGINE', 256, 34, 28, p.tone, 'center');
  const w = 440 / n;
  cells.forEach(([name, k, pct, temp], i) => {
    const x = 36 + w * (i + 0.5), bar = Math.min(56, w * 0.5), col = k > 0.05 ? (k > 1.01 ? WARN : p.tone) : FOE;
    path(c, p.tone, 3, [x - bar / 2, 96, x + bar / 2, 96, x + bar / 2, 330, x - bar / 2, 330], true);
    c.fillStyle = col;
    c.fillRect(x - bar / 2 + 5, 325 - 224 * Math.min(1, k), bar - 10, 224 * Math.min(1, k));
    print(c, name, x, 72, 26, PALE, 'center');
    print(c, pct, x, 360, n > 2 ? 30 : 38, col, 'center');
    print(c, `${Math.round(temp)}°`, x, 400, n > 2 ? 24 : 30, p.tone, 'center');
  });
  path(c, p.tone, 3, [36, 440, 476, 440, 476, 468, 36, 468], true);
  c.fillStyle = r.fuel < 0.15 ? FOE : p.tone;
  c.fillRect(41, 445, 430 * r.fuel, 18);
  print(c, `FUEL ${Math.round(r.fuel * 100)} %`, 256, 490, 24, r.fuel < 0.15 ? FOE : PALE, 'center');
}
function flight(c: Ctx, r: Readings, p: PageSpec) {
  const px = 7.2, o = r.pitch * DEG * px;
  c.save();
  c.beginPath();
  c.rect(96, 60, 320, 350);
  c.clip();
  c.translate(256, 235);
  c.rotate(-r.roll);
  c.fillStyle = '#1f62a0';
  c.fillRect(-500, -900 + o, 1000, 900);
  c.fillStyle = '#6e4a27';
  c.fillRect(-500, o, 1000, 900);
  path(c, '#fff', 4, [-500, o, 500, o]);
  for (let d = -80; d <= 80; d += 10) if (d) { const y = o - d * px; path(c, '#fff', 3, [-50, y, 50, y]); print(c, String(Math.abs(d)), -64, y, 20, '#fff', 'right'); }
  c.restore();
  path(c, WARN, 7, [166, 235, 222, 235, 236, 250]);
  path(c, WARN, 7, [346, 235, 290, 235, 276, 250]);
  c.fillStyle = WARN;
  c.fillRect(251, 230, 10, 10);
  for (const [x, v, t] of [[6, speedOf(r, p), p.metric ? 'KM/H' : 'KT'], [420, heightOf(r, p), p.metric ? 'M' : 'FT']] as const) {
    path(c, p.tone, 3, [x, 210, x + 86, 210, x + 86, 260, x, 260], true);
    print(c, v, x + 43, 237, v.length > 4 ? 25 : 30, PALE, 'center');
    print(c, t, x + 43, 192, 20, p.tone, 'center');
  }
  const a = r.heading;
  for (let d = Math.ceil((a - 28) / 5) * 5; d <= a + 28; d += 5) { const x = 256 + (d - a) * 6.5; path(c, p.tone, 3, [x, 430, x, d % 10 ? 440 : 448]); if (d % 10 === 0) print(c, String((((d % 360) + 360) % 360) / 10).padStart(2, '0'), x, 466, 22, p.tone, 'center'); }
  path(c, PALE, 4, [246, 416, 256, 428, 266, 416]);
  print(c, `G ${r.s.gLoad.toFixed(1)}`, 10, 34, 26, p.tone);
  print(c, `M ${r.mach.toFixed(2)}`, 502, 34, 26, p.tone, 'right');
  print(c, bearing(r), 256, 34, 32, PALE, 'center');
}
const NAMES: Record<string, string> = { engine: 'ENGINE', fuel: 'FUEL TANK', radiator: 'COOLING', wing_l: 'LEFT WING', wing_r: 'RIGHT WING', tail: 'TAIL', controls: 'CONTROLS', gear: 'GEAR', ammo: 'AMMO', radar: 'RADAR', avionics: 'AVIONICS' };
function systems(c: Ctx, r: Readings, p: PageSpec) {
  print(c, 'SYSTEMS', 256, 34, 28, p.tone, 'center');
  const down = r.gear > 0.98 ? 'DOWN' : r.gear > 0.02 ? 'MOVING' : 'UP';
  const rows: [string, string, string][] = [['GEAR', down, r.gear > 0.02 && r.gear < 0.98 ? WARN : PALE], ['HYDRAULICS', `${Math.round(r.oil * 100)} %`, r.oil < 0.6 ? FOE : PALE]];
  const worst = new Map<string, number>();
  r.def.modules.forEach((m, i) => { const q = r.s.modules[i], k = q && q.max > 0 ? q.hp / q.max : 1; worst.set(m.type, Math.min(worst.get(m.type) ?? 1, k)); });
  for (const [t, k] of worst) if (NAMES[t]) rows.push([NAMES[t]!, k > 0.7 ? 'OK' : k > 0 ? 'DAMAGED' : 'FAILED', k > 0.7 ? p.tone : k > 0 ? WARN : FOE]);
  if (r.s.fire > 0) rows.unshift(['FIRE', `${Math.round(r.s.fire)} S`, FOE]);
  rows.slice(0, 10).forEach(([a, b, col], i) => { const y = 88 + i * 42; print(c, a, 30, y, 26, p.tone); print(c, b, 482, y, 26, col, 'right'); });
}
function steer(c: Ctx, r: Readings, p: PageSpec) {
  const own = around.map?.spawns[r.s.team], f = r.def.rotor ? own?.ground[0] : own?.airfield, rows: string[] = [];
  if (f) {
    const dx = f.x - r.s.pos.x, dz = f.z - r.s.pos.z, d = Math.atan2(dx, -dz) * DEG;
    rows.push(`HOME  ${String(Math.round((d + 360) % 360)).padStart(3, '0')}°`, `DIST  ${(Math.hypot(dx, dz) / 1000).toFixed(1)} KM`);
  }
  const m = Math.floor((r.hour % 1) * 60);
  rows.push(`ALT   ${heightOf(r, p)} ${p.metric ? 'M' : 'FT'}`, `TIME  ${String(Math.floor(r.hour)).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  rows.forEach((t, i) => print(c, t, 24, 170 + i * 64, 50, p.tone));
}
function warner(c: Ctx, r: Readings, p: PageSpec) {
  const h = r.heading / DEG, cs = Math.cos(h), sn = Math.sin(h);
  c.save();
  c.translate(256, 256);
  c.strokeStyle = p.tone;
  c.lineWidth = 5;
  for (const q of [90, 210]) { c.beginPath(); c.arc(0, 0, q, 0, TAU); c.stroke(); }
  path(c, p.tone, 5, [-16, 0, 16, 0]);
  path(c, p.tone, 5, [0, -16, 0, 16]);
  for (const m of around.world?.shells.values() ?? []) {
    if (m.targetId !== r.s.id || !m.def.guidance) continue;
    const dx = m.pos.x - r.s.pos.x, dz = m.pos.z - r.s.pos.z, l = Math.hypot(dx, dz) || 1, q = 60 + Math.min(1, l / 5000) * 140, x = ((dx * cs + dz * sn) / l) * q, y = ((-dx * sn + dz * cs) / l) * q;
    path(c, FOE, 7, [x, y - 26, x + 26, y, x, y + 26, x - 26, y], true);
    print(c, 'M', x, y + 2, 30, FOE, 'center');
  }
  c.restore();
}
function hover(c: Ctx, r: Readings, p: PageSpec) {
  const px = 6, { s } = r, h = r.heading / DEG, cs = Math.cos(h), sn = Math.sin(h), over = Math.max(0, s.pos.y - r.def.gearHeight - Math.max(around.map?.height(s.pos.x, s.pos.z) ?? 0, around.map?.waterLevel ?? 0)), torque = heliReadout(s).torque * 100, worst = s.rpm < 0.92;
  c.save();
  c.beginPath();
  c.rect(110, 62, 292, 340);
  c.clip();
  c.translate(256, 232);
  c.save();
  c.rotate(-r.roll);
  for (let d = -60; d <= 60; d += 10) { const y = (r.pitch * DEG - d) * px, w = d ? 44 : 170; path(c, p.tone, d ? 2 : 4, [-w, y, -18, y]); path(c, p.tone, d ? 2 : 4, [18, y, w, y]); if (d) print(c, String(Math.abs(d)), -w - 8, y, 18, p.tone, 'right'); }
  c.restore();
  path(c, PALE, 5, [-56, 0, -22, 0, -11, 14, 0, 0, 11, 14, 22, 0, 56, 0]);
  const side = Math.max(-140, Math.min(140, (s.vel.x * cs + s.vel.z * sn) * -14)), on = Math.max(-150, Math.min(150, (-s.vel.x * sn + s.vel.z * cs) * 14));
  path(c, WARN, 6, [0, 0, -side, on]);
  c.beginPath(); c.arc(-side, on, 9, 0, TAU); c.stroke();
  c.restore();
  const a = r.heading;
  for (let d = Math.ceil((a - 34) / 10) * 10; d <= a + 34; d += 10) { const x = 256 + (d - a) * 6; path(c, p.tone, 3, [x, 44, x, 56]); print(c, String((((d % 360) + 360) % 360) / 10).padStart(2, '0'), x, 28, 22, p.tone, 'center'); }
  path(c, PALE, 4, [246, 72, 256, 58, 266, 72]);
  print(c, `${Math.round(torque)}%`, 14, 110, 40, torque > 100 ? FOE : PALE);
  print(c, 'TORQUE', 14, 78, 20, p.tone);
  print(c, `${Math.round(s.rpm * 100)}%`, 14, 180, 32, worst ? FOE : PALE);
  print(c, 'ROTOR', 14, 150, 20, p.tone);
  print(c, speedOf(r, p), 14, 262, 40, PALE);
  print(c, p.metric ? 'KM/H' : 'KT', 14, 230, 20, p.tone);
  print(c, String(Math.round(over * (p.metric ? 1 : 3.28084))), 498, 262, 40, PALE, 'right');
  print(c, 'RADAR FT', 498, 230, 20, p.tone, 'right');
  const bar = Math.max(-1, Math.min(1, r.climb / 10)) * 110;
  path(c, p.tone, 3, [486, 296, 486, 410]);
  path(c, PALE, 7, [474, 353 - bar * 0.5, 498, 353 - bar * 0.5]);
  path(c, p.tone, 3, [36, 440, 476, 440, 476, 466, 36, 466], true);
  c.fillStyle = r.fuel < 0.15 ? FOE : p.tone;
  c.fillRect(41, 445, 430 * r.fuel, 16);
  print(c, `FUEL ${Math.round(r.fuel * 100)} %`, 256, 490, 24, r.fuel < 0.15 ? FOE : PALE, 'center');
}
const DRAW: Record<PageKind, (c: Ctx, r: Readings, p: PageSpec) => void> = { situation, map: situation, stores, engine, flight, systems, steer, warner, hover };

export class Screens {
  readonly canvas = document.createElement('canvas');
  private readonly c: Ctx;
  private readonly pages: readonly PageSpec[];
  private next = 0;
  constructor(pages: readonly PageSpec[]) {
    this.pages = pages;
    this.canvas.width = CELL * SCREEN_GRID;
    this.canvas.height = CELL * SCREEN_GRID;
    // Without this the browser draws on the graphics card and builds programs for it at the first look inside: up to 1 s of standstill.
    this.c = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.c.textBaseline = 'middle';
    this.c.lineJoin = 'round';
  }
  draw(r: Readings, all: boolean) {
    for (let k = all ? this.pages.length : 1; k > 0; k--) {
      const i = this.next, p = this.pages[i], c = this.c;
      this.next = (i + 1) % this.pages.length;
      c.save();
      c.translate((i % SCREEN_GRID) * CELL, Math.floor(i / SCREEN_GRID) * CELL);
      c.beginPath();
      c.rect(0, 0, CELL, CELL);
      c.clip();
      c.fillStyle = '#020604';
      c.fillRect(0, 0, CELL, CELL);
      DRAW[p.kind](c, r, p);
      c.restore();
    }
  }
}
