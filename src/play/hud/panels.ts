import { clamp } from '../../core/math.ts';
import type { HitReport, PlateHit } from '../../core/types/hits.ts';
import type { ZoneState } from '../../core/types/state.ts';
import { CAPTURE_S } from '../../battle/match/consts.ts';
import { freeRoam } from '../../battle/match/size.ts';
import { keyLabel } from '../input/keys.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { note, pin } from './marks.ts';
import { drawMapBase, drawMapCalls, drawMapSelf, drawMapSites, drawMapUnits, toMapX, toMapY, type MapView } from './map/mapDraw.ts';
import { GRID_M } from './map/mapImage.ts';
import { C, teamColor } from '../../view/colours.ts';
import { T, type Pen } from './pen.ts';

const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
function shade(p: Pen, x: number, y: number, w: number, h: number) {
  p.path.fixed(`shade${w.toFixed()}:${h.toFixed()}`, p.snap(x), p.snap(y), [0, 0, w, h], (c) => {
    const across = c.createLinearGradient(0, 0, w, 0), down = c.createLinearGradient(0, 0, 0, h);
    for (const [at, a] of [[0, 0], [0.22, 0.66], [0.78, 0.66], [1, 0]]) across.addColorStop(at, `rgba(14,17,19,${a})`);
    c.fillStyle = across;
    c.fillRect(0, 0, w, h);
    down.addColorStop(0.7, '#000');
    down.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = down;
    c.fillRect(0, 0, w, h);
  });
}
export function drawScore(p: Pen, f: HudFrame, top = 0, small = false): void {
  const { w, r } = p, wd = f.session.world, cx = w / 2, u = small ? 10 : r, px = (rem: number) => (rem * u) / p.k, y = top + (small ? 2.4 : 5) * u, s = (small ? 2.7 : 4) * u, step = (small ? 3.5 : 5) * u, t = Math.max(0, Math.ceil(wd.clock));
  shade(p, cx - (small ? 16 : 37) * u, 0, (small ? 32 : 74) * u, top + (small ? 6.6 : 12.6) * u);
  wd.zones.forEach((z, i) => pin(p, z, cx + (i - (wd.zones.length - 1) / 2) * step, y, s, true));
  p.text(wd.phase === 'warmup' ? `Starts in ${t} s` : wd.phase === 'ended' ? 'Battle over' : clockOf(t), cx, y + (small ? 3.2 : 5.6) * u, px(small ? 1.4 : 2.4), C.paper, 0);
  if (freeRoam(wd)) return;
  for (const team of ['blue', 'red'] as const) {
    const q = team === f.me.team ? -1 : 1;
    p.text(String(Math.max(0, Math.ceil(wd.tickets[team]))), cx + q * (small ? 5.8 : 8.2) * u, y + (small ? 0.9 : 2.1) * u, px(small ? 2.5 : 6), teamColor(team), -q, 'head', 2);
  }
}

export function siteWord(f: HudFrame): { zone: ZoneState; text: string; news: string } | null {
  const v = f.vehicle, { zones, phase } = f.session.world, team = f.me.team;
  if (!v || f.def?.kind !== 'ground') return null;
  const zone = zones.find((z) => (v.pos.x - z.x) ** 2 + (v.pos.z - z.z) ** 2 <= z.radius * z.radius);
  if (!zone) return null;
  const goal = team === 'blue' ? 1 : -1, [ours, foes] = team === 'blue' ? [zone.blueIn, zone.redIn] : [zone.redIn, zone.blueIn];
  if (foes > 0) return { zone, text: `Inside site ${zone.id}: an enemy is here too`, news: 'Enemy in the site' };
  if (phase !== 'battle' || zone.control === goal) return { zone, text: `Inside site ${zone.id}`, news: '' };
  const left = Math.ceil((Math.abs(goal - zone.control) * CAPTURE_S) / Math.min(2, 1 + (Math.max(1, ours) - 1) * 0.5));
  return { zone, text: `Inside site ${zone.id}: yours in ${left} s`, news: `Ours in ${left} s` };
}
export function drawInside(p: Pen, f: HudFrame, top: number): number {
  const told = siteWord(f);
  return told?.news ? note(p, top, told.news, told.zone) : top;
}

const lower = (s: string) => (/^(\S+[A-Z\d]|Flak|Ford|Maybach|Oilgear|Olvar|Torqmatic)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
export function decisive(r: HitReport): PlateHit | null {
  const through = r.outcome === 'pen' || r.outcome === 'kill', stopped = through ? undefined : r.plates.find((x) => x.result !== 'pen');
  return stopped ?? r.plates.reduce<PlateHit | null>((m, x) => ((!through || x.result === 'pen') && (!m || x.effectiveMm > m.effectiveMm) ? x : m), null);
}
export function hitDetail(r: HitReport): { plate: string; parts: string } {
  const pl = decisive(r);
  const plate = pl ? `${pl.name}, ${Math.round(pl.thicknessMm)} mm${pl.material === 'cast' ? ' cast' : ''} at ${Math.round(pl.angleDeg)}°: ${Math.round(pl.effectiveMm)} mm effective, round had ${Math.round(pl.penMm)} mm` : '';
  const out = r.parts.filter((x) => x.killed), hurt = r.parts.filter((x) => !x.killed && x.after < x.before);
  const bits = [
    ...out.slice(0, 4).map((x) => `${lower(x.name)} ${x.kind === 'crew' ? 'knocked out' : 'destroyed'}`),
    ...hurt.slice(0, Math.max(0, 4 - out.length)).map((x) => `${lower(x.name)} ${x.kind === 'crew' ? 'wounded' : 'damaged'}`),
  ].join(', ');
  return { plate, parts: bits.charAt(0).toUpperCase() + bits.slice(1) };
}
const mini: MapView = { x: 0, y: 0, size: 0, cx: 0, cz: 0, half: 0, style: 'night' };
export function drawMinimap(p: Pen, f: HudFrame, fd: Feeds, at0: { x: number; y: number; w: number } | null = null): void {
  const { k, r, w, h, c } = p, s = f.session, v = f.vehicle, at = v?.pos ?? f.camera.position, H = s.map.groundHalf, size = p.snap(at0?.w ?? 27 * r), air = f.def?.kind === 'air', rim = at0 ? 2 : 0.2 * r;
  const x0 = Math.min(-H, at.x - 500), x1 = Math.max(H, at.x + 500), z0 = Math.min(-H, at.z - 500), z1 = Math.max(H, at.z + 500);
  const half = air ? Math.max(x1 - x0, z1 - z0) / 2 : Math.min(850, H);
  mini.size = size;
  mini.x = p.snap(at0?.x ?? w - 3 * r - size);
  mini.y = p.snap(at0?.y ?? h - 2.4 * r - size);
  mini.half = half;
  mini.cx = air ? (x0 + x1) / 2 : clamp(at.x, half - H, H - half);
  mini.cz = air ? (z0 + z1) / 2 : clamp(at.z, half - H, H - half);
  const e = f.camera.matrixWorld.elements, down = f.view === 'bombsight', vx = down ? e[4]! : -e[8]!, vz = down ? e[6]! : -e[10]!;
  p.plate(mini.x - rim, mini.y - rim, size + rim * 2, size + rim * 2, 'rgba(14,17,19,.8)');
  c.save();
  p.clip(mini.x, mini.y, size, size);
  drawMapBase(p, s, mini);
  drawMapUnits(p, s, mini, v, f.me.team, fd, (at0 ? 9 : 10) * k);
  if (v) drawMapSelf(p, mini, v, vx, vz, 2 * Math.atan(Math.tan((f.camera.fov * Math.PI) / 360) * f.camera.aspect), (at0 ? 8 : 9) * k);
  p.restore();
  const apart = Math.min(...s.map.zones.slice(1).map((z, i) => Math.hypot(z.x - s.map.zones[i]!.x, z.z - s.map.zones[i]!.z))) * (size / (2 * half));
  drawMapSites(p, mini, s.world.zones, Math.min(at0 ? 17 : 2.7 * r, Math.max(9 * k, apart * 0.9)));
  drawMapCalls(p, mini, fd.notes);
  if (at0) return;
  const label = keyLabel('map'), kw = Math.max(3 * r, p.width(label, T.t6) + 1.2 * r), x = p.snap(mini.x - 0.8 * r - kw), y = p.snap(mini.y + size - 3 * r);
  p.rect(x, y, kw, 3 * r, C.plate);
  p.text(label, x + kw / 2, y + 2.15 * r, T.t6, C.paper, 0, 'text', 0);
}

export function sheetMargin(p: Pen, m: MapView, pad: number, ink = '#26231d', soft = '#4a4436'): void {
  const { c, k } = p, n = Math.floor(m.half / GRID_M), t = pad * 0.22, px = (pad * 0.5) / k;
  c.strokeStyle = ink;
  c.lineWidth = 1.6 * k;
  c.strokeRect(m.x, m.y, m.size, m.size);
  p.path.start();
  for (let i = -n; i <= n; i++) {
    const x = toMapX(m, i * GRID_M), y = toMapY(m, i * GRID_M);
    p.path.move(x, m.y); p.path.to(x, m.y - t);
    p.path.move(x, m.y + m.size); p.path.to(x, m.y + m.size + t);
    p.path.move(m.x, y); p.path.to(m.x - t, y);
    p.path.move(m.x + m.size, y); p.path.to(m.x + m.size + t, y);
  }
  p.path.stroke(ink, k);
  for (let i = -n; i < n; i++) {
    p.text(String(41 + i + n), toMapX(m, (i + 0.5) * GRID_M), m.y - pad * 0.32, px, soft, 0, 'text', 0);
    p.text(String(76 - i - n), m.x - pad * 0.52, toMapY(m, (i + 0.5) * GRID_M) + pad * 0.18, px, soft, 0, 'text', 0);
  }
}
