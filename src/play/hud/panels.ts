import { clamp, compass } from '../../core/math.ts';
import type { HitReport, PlateHit } from '../../core/types/hits.ts';
import type { ZoneState } from '../../core/types/state.ts';
import { BLOC } from '../../content/blocs.ts';
import { CAPTURE_S } from '../../battle/match/consts.ts';
import { freeRoam } from '../../battle/match/size.ts';
import { graspOf, keyLabel } from '../input/keys.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { drawSign } from './glyphs.ts';
import { drawMapBase, drawMapCalls, drawMapSelf, drawMapSites, drawMapUnits, siteBoard, toMapX, toMapY, type MapView } from './map/mapDraw.ts';
import { GRID_M, drawGrid } from './map/mapImage.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { SKY, clockText, inWords, sightText, type Sky } from './sky.ts';

export function drawScore(p: Pen, f: HudFrame): void {
  const { k, w } = p, wd = f.session.world, cx = w / 2, y = 32 * k, gap = 58 * k, len = 176 * k;
  let blue = 0, red = 0;
  wd.zones.forEach((z, i) => {
    if (z.owner === 'blue') blue++;
    if (z.owner === 'red') red++;
    siteBoard(p, z, cx + (i - 1) * 33 * k, y - 4 * k, 25 * k, true, 0.72);
  });
  const t = Math.max(0, Math.ceil(wd.clock)), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  if (freeRoam(wd)) {
    p.text(clock, cx, y + 28 * k, 15, C.dim, 0);
    p.back(cx - gap, 4 * k, gap * 2, 62 * k);
    return;
  }
  for (const t of ['blue', 'red'] as const) {
    const s = t === 'blue' ? -1 : 1, x = cx + s * gap, n = Math.max(0, Math.ceil(wd.tickets[t])), col = teamColor(t);
    p.text(String(n), x, y, 30, col, -s, 'head', 3.2);
    const nw = p.width(String(n), 30, 'head'), bleed = t === 'blue' ? red - blue : blue - red;
    if (bleed > 0 && wd.phase === 'battle') {
      p.path.start();
      for (let i = 0; i < Math.min(bleed, 3); i++) { const q = x + s * (nw + (11 + i * 8) * k); p.path.move(q - 3.4 * k, y - 13 * k); p.path.to(q, y - 7 * k); p.path.to(q + 3.4 * k, y - 13 * k); }
      p.ink(col, 2, 2);
    }
    if (t === f.me.team) { const you = `You: ${t.toUpperCase()}`, tw = p.width(you, 14) + 12 * k; p.rect(s < 0 ? x - len : x + len - tw, y - 16 * k, tw, 20 * k, col); p.text(you, x + s * (len - 6 * k), y - 1.2 * k, 14, C.ink, s, 'text', 0); }
    else p.text(t.toUpperCase(), x + s * len, y - k, 14, col, s);
    const left = Math.min(x, x + s * len), q = len * clamp(n / wd.stake, 0, 1);
    p.rect(left - k, y + 8 * k, len + 2 * k, 5 * k, C.halo);
    p.rect(left, y + 9 * k, len, 3 * k, C.hair);
    p.rect(s < 0 ? x - q : x, y + 9 * k, q, 3 * k, col);
    if (!wd.blocs) continue;
    const end = x + s * len;
    drawSign(p, wd.blocs[t], end - s * 7.5 * k, y + 23 * k, 15 * k, C.paper);
    p.text(BLOC[wd.blocs[t]].name, end - s * 21 * k, y + 28 * k, 14, C.dim, s);
  }
  p.text(wd.phase === 'warmup' ? `Starts in ${t} s` : wd.phase === 'ended' ? 'Battle over' : clock, cx, y + 28 * k, 15, t < 120 ? C.paper : C.dim, 0);
  p.back(cx - gap - len - 10 * k, 4 * k, (gap + len + 10 * k) * 2, 62 * k);
}

export function siteWord(f: HudFrame): { zone: ZoneState; text: string; tone: string } | null {
  const v = f.vehicle, { zones, phase } = f.session.world, team = f.me.team;
  if (!v || f.def?.kind !== 'ground') return null;
  const zone = zones.find((z) => (v.pos.x - z.x) ** 2 + (v.pos.z - z.z) ** 2 <= z.radius * z.radius);
  if (!zone) return null;
  const goal = team === 'blue' ? 1 : -1, [ours, foes] = team === 'blue' ? [zone.blueIn, zone.redIn] : [zone.redIn, zone.blueIn];
  if (foes > 0) return { zone, text: `Inside site ${zone.id}: an enemy is here too`, tone: C.signal };
  if (phase !== 'battle' || zone.control === goal) return { zone, text: `Inside site ${zone.id}`, tone: C.paper };
  return { zone, text: `Inside site ${zone.id}: yours in ${Math.ceil((Math.abs(goal - zone.control) * CAPTURE_S) / Math.min(2, 1 + (Math.max(1, ours) - 1) * 0.5))} s`, tone: teamColor(team) };
}
export function drawInside(p: Pen, f: HudFrame): number {
  const told = siteWord(f), { k, w } = p;
  if (!told) return 0;
  const tw = p.width(told.text, 18), wide = tw + 46 * k, x = w / 2 - wide / 2, y = 68 * k;
  p.plate(x, y, wide, 28 * k, C.plate);
  siteBoard(p, told.zone, x + 16 * k, y + 14 * k, 19 * k, true, 0.74);
  p.text(told.text, x + 34 * k, y + 20 * k, 18, told.tone, -1, 'text', 0);
  return 32 * k;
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
function drawSky(p: Pen, f: HudFrame, sky: Sky) {
  const { k } = p, w = f.session.world, x = mini.x, r = mini.x + mini.size, y = mini.y - 33 * k, now = w.weather, ms = Math.hypot(now.wind[0], now.wind[1]), sight = sightText(w, f.vehicle?.pos ?? f.camera.position);
  sky.tick(w);
  p.text(clockText(now.hour), x, y, 17, C.paper, -1, 'head');
  p.text(SKY[now.kind], x + p.width('00:00', 17, 'head') + 9 * k, y, 14, C.paper);
  const speed = `${Math.round(ms * 3.6)} km/h`;
  p.text(speed, r, y, 14, C.paper, 1);
  if (ms > 0.6) {
    p.path.start(r - p.width(speed, 14) - 15 * k, y - 5 * k, Math.atan2(now.wind[0], -now.wind[1]));
    p.path.move(0, 8 * k); p.path.to(0, -7 * k); p.path.move(-4.5 * k, -2 * k); p.path.to(0, -8 * k); p.path.to(4.5 * k, -2 * k);
    p.ink(C.paper, 1.8, 2);
  }
  if (sight) p.text(sight, r, y - 21 * k, 14, C.signal, 1);
  if (sky.soon) p.text(`${sky.soon.text} ${inWords(sky.soon.inS)}`, x, y - 21 * k, 14, C.signal);
}
export function drawMinimap(p: Pen, f: HudFrame, fd: Feeds, sky: Sky | null, at0: { x: number; y: number; w: number } | null = null): void {
  const { k, w, h, c } = p, s = f.session, v = f.vehicle, at = v?.pos ?? f.camera.position, H = s.map.groundHalf, size = p.snap(at0?.w ?? 214 * k), air = f.def?.kind === 'air';
  const x0 = Math.min(-H, at.x - 500), x1 = Math.max(H, at.x + 500), z0 = Math.min(-H, at.z - 500), z1 = Math.max(H, at.z + 500);
  const half = air ? Math.max(x1 - x0, z1 - z0) / 2 : Math.min(850, H);
  mini.size = size;
  mini.x = p.snap(at0?.x ?? w - 26 * k - size);
  mini.y = p.snap(at0?.y ?? h - 26 * k - size);
  mini.half = half;
  mini.cx = air ? (x0 + x1) / 2 : clamp(at.x, half - H, H - half);
  mini.cz = air ? (z0 + z1) / 2 : clamp(at.z, half - H, H - half);
  const e = f.camera.matrixWorld.elements, down = f.view === 'bombsight', vx = down ? e[4]! : -e[8]!, vz = down ? e[6]! : -e[10]!;
  c.save();
  p.clip(mini.x, mini.y, size, size);
  c.globalAlpha = 0.9;
  drawMapBase(p, s, mini);
  c.globalAlpha = 1;
  drawGrid(p, mini, H);
  drawMapUnits(p, s, mini, v, f.me.team, fd, 11 * k);
  if (v) drawMapSelf(p, mini, v, vx, vz, 2 * Math.atan(Math.tan((f.camera.fov * Math.PI) / 360) * f.camera.aspect), 8 * k);
  p.restore();
  drawMapSites(p, mini, s.world.zones);
  drawMapCalls(p, mini, fd.notes);
  frameTicks(p, mini, C.dim);
  if (!sky) return;
  p.text(`${String(Math.round(compass({ x: vx, z: vz })) % 360).padStart(3, '0')}°`, mini.x, mini.y - 9 * k, 17, C.paper, -1, 'head');
  p.text(graspOf('map') === 'hold' ? `Hold ${keyLabel('map')} for the map` : `${keyLabel('map')} opens the map`, mini.x + size, mini.y - 9 * k, 13, C.dim, 1);
  drawSky(p, f, sky);
  const rows = sky.soon || sightText(s.world, at) ? 70 : 49;
  p.back(mini.x - 7 * k, mini.y - rows * k, size + 14 * k, (rows - 1) * k);
}
function frameTicks(p: Pen, m: MapView, col: string) {
  const { k } = p, r = m.x + m.size, b = m.y + m.size, t = 5 * k;
  p.path.start();
  for (const [x0, y0, x1, y1] of [[m.x, m.y, r, m.y], [r, m.y, r, b], [r, b, m.x, b], [m.x, b, m.x, m.y]]) { p.path.move(x0, y0); p.path.to(x1, y1); }
  for (let g = Math.ceil((m.cx - m.half) / GRID_M) * GRID_M; g < m.cx + m.half; g += GRID_M) { const x = toMapX(m, g); p.path.move(x, m.y); p.path.to(x, m.y - t); p.path.move(x, b); p.path.to(x, b + t); }
  for (let g = Math.ceil((m.cz - m.half) / GRID_M) * GRID_M; g < m.cz + m.half; g += GRID_M) { const y = toMapY(m, g); p.path.move(m.x, y); p.path.to(m.x - t, y); p.path.move(r, y); p.path.to(r + t, y); }
  p.ink(col, 1.3, 1.6);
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
