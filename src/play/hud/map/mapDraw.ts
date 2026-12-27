import { clamp } from '../../../core/math.ts';
import type { GameSession } from '../../../battle/session.ts';
import type { Team, VehicleId } from '../../../core/types/ids.ts';
import type { VehicleState, ZoneState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import { ARTY, SPOT_S } from '../../../battle/match/consts.ts';
import type { Feeds } from '../feeds.ts';
import { pin, unit as unitMark } from '../marks.ts';
import { mapImage, type MapStyle } from './mapImage.ts';
import { C, teamColor, teamInk } from '../../../view/colours.ts';
import { T, type Pen } from '../pen.ts';

export interface MapView { x: number; y: number; size: number; cx: number; cz: number; half: number; style: MapStyle; }
export interface MapNote { x: number; z: number; age: number; kind: 'ping' | 'artillery' | 'spotted' | 'hit'; team: Team; by: string; r?: number; foe?: { id: number; def: VehicleId; y: number }; }
export const NOTE_S: Record<MapNote['kind'], number> = { ping: 10, artillery: ARTY.delayS + ARTY.overS, spotted: SPOT_S, hit: SPOT_S };
export const noteAlpha = (n: MapNote): number => (n.foe ? clamp((NOTE_S[n.kind] - n.age) / 13, 0, 1) ** 0.6 : clamp((NOTE_S[n.kind] - n.age) / 1.5, 0, 1));

export const mapTeam = (style: MapStyle, t: Team | null): string => (style === 'sheet' ? (t ? teamInk(t) : '#26231d') : teamColor(t));
export const toMapX = (m: MapView, x: number): number => m.x + ((x - m.cx) / m.half * 0.5 + 0.5) * m.size;
export const toMapY = (m: MapView, z: number): number => m.y + ((z - m.cz) / m.half * 0.5 + 0.5) * m.size;

export function drawMapBase(p: Pen, s: GameSession, m: MapView): void {
  const { c } = p, H = s.map.groundHalf, k = m.size / (2 * m.half), img = mapImage(s.map, m.style, 2 * H * k * p.dpr);
  c.fillStyle = m.style === 'sheet' ? '#bdb79c' : '#171d19';
  c.fillRect(m.x, m.y, m.size, m.size);
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, toMapX(m, -H), toMapY(m, -H), 2 * H * k, 2 * H * k);
}
const heading = (v: VehicleState) => { const q = v.quat; return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); };

export function mapText(p: Pen, m: MapView, text: string, x: number, y: number, size: number): void {
  const { c, k } = p, night = m.style === 'night';
  if (!night) {
    p.setFont(size, 'text');
    c.textAlign = 'center';
    c.strokeStyle = 'rgba(232,224,202,.9)';
    c.lineWidth = 4 * k;
    c.strokeText(text, x, y);
    p.resetAlign();
  }
  p.text(text, x, y, size, night ? C.paper : '#26231d', 0, 'text', night ? 3 : 0);
}
const LETTER = 15;
const letterY = (p: Pen, m: MapView, z: { z: number; radius: number }) => toMapY(m, z.z) - (z.radius / (2 * m.half)) * m.size - (LETTER / 2 + 1.5) * p.k;
export function drawMapSites(p: Pen, m: MapView, zones: readonly ZoneState[], s = LETTER * p.k * 1.3): void {
  const b = s * 0.72;
  for (const z of zones) pin(p, z, clamp(toMapX(m, z.x), m.x + b, m.x + m.size - b), clamp(m.size > 400 * p.k ? letterY(p, m, z) : toMapY(m, z.z), m.y + b, m.y + m.size - b), s);
}
export function strikeWordY(p: Pen, m: MapView, zones: GameSession['map']['zones'], x: number, y: number, r: number, wide: number): number {
  const { k } = p, tall = (LETTER / 2 + 2) * k, ring = (z: { radius: number }) => (z.radius / (2 * m.half)) * m.size;
  const beside = zones.filter((z) => Math.abs(toMapX(m, z.x) - x) < wide / 2 + Math.max(tall, ring(z)));
  for (const at of [y + r + 14 * k, y - r - 7 * k]) if (!beside.some((z) => at > letterY(p, m, z) - tall && at - 12 * k < toMapY(m, z.z) + ring(z))) return at;
  return Math.min(...beside.map((z) => letterY(p, m, z))) - tall;
}
export function callMark(p: Pen, x: number, y: number, tall: number): void {
  const foot = y - tall * 0.27, top = y - tall * 0.95;
  p.path.start();
  p.path.move(x - tall * 0.16, top); p.path.to(x + tall * 0.16, top); p.path.to(x + tall * 0.08, foot); p.path.to(x - tall * 0.08, foot); p.path.close();
  p.path.bow(x, y, tall * 0.13, 0, 7);
  p.path.stroke(C.ink, tall * 0.14);
  p.path.fill(C.signal);
}
export function drawMapCalls(p: Pen, m: MapView, notes: readonly MapNote[]): void {
  const { c, k } = p, tall = (m.size > 400 * k ? 20 : 15) * k;
  for (const n of notes) {
    if (n.kind !== 'ping') continue;
    c.globalAlpha = noteAlpha(n);
    callMark(p, clamp(toMapX(m, n.x), m.x + tall * 0.3, m.x + m.size - tall * 0.3), clamp(toMapY(m, n.z), m.y + tall, m.y + m.size - tall * 0.3), tall);
    c.globalAlpha = 1;
  }
}

function drawStrike(p: Pen, m: MapView, n: MapNote, zones: GameSession['map']['zones']) {
  const { c, k } = p, x = toMapX(m, n.x), y = toMapY(m, n.z), r = Math.max(2.5 * k, (n.r! / (2 * m.half)) * m.size), left = ARTY.delayS - n.age;
  p.path.start();
  p.path.bow(x, y, r, 0, 7);
  c.globalAlpha = left > 0 ? 0.16 : 0.3 + 0.2 * Math.sin(n.age * 14);
  p.path.fill(mapTeam(m.style, n.team));
  c.globalAlpha = 1;
  p.path.stroke(mapTeam(m.style, n.team), 1.5 * k);
  if (m.size < 400 * k) return;
  const word = left > 0 ? `Shells in ${Math.ceil(left)} s` : 'Shells falling';
  mapText(p, m, word, x, strikeWordY(p, m, zones, x, y, r, p.width(word, 13)), 13);
}
export function drawMapUnits(p: Pen, s: GameSession, m: MapView, mine: VehicleState | null, team: Team, { notes, nuke }: Pick<Feeds, 'notes' | 'nuke'>, unit: number): void {
  const { c, k } = p, w = s.world, per = m.size / (2 * m.half);
  for (const z of w.zones) {
    p.path.start();
    p.path.bow(toMapX(m, z.x), toMapY(m, z.z), z.radius * per, 0, 7);
    p.path.stroke(mapTeam(m.style, z.owner), 1.2 * k);
  }
  for (const n of notes) if (n.kind === 'artillery') drawStrike(p, m, n, s.map.zones);
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i], x = toMapX(m, n.x), y = toMapY(m, n.z);
    if (!n.foe) continue;
    c.globalAlpha = noteAlpha(n);
    unitMark(p, x, y, unit * 0.62, n.team);
    c.globalAlpha = 1;
  }
  for (const v of w.vehicles.values()) {
    if (!v.alive || v === mine || (v.team !== team && v.id !== nuke?.vehicleId)) continue;
    const x = toMapX(m, v.pos.x), y = toMapY(m, v.pos.z);
    if (x < m.x || y < m.y || x > m.x + m.size || y > m.y + m.size) continue;
    unitMark(p, x, y, unit * 0.62, v.team);
  }
}
export function drawMapName(p: Pen, s: GameSession, m: MapView, mine: VehicleState | null, team: Team, notes: readonly MapNote[], px: number, py: number): void {
  const { k } = p;
  let near = 26 * k, name = '', x = 0, y = 0;
  const look = (wx: number, wz: number, up: number, text: () => string) => {
    const q = toMapX(m, wx), r = toMapY(m, wz), d = Math.hypot(q - px, r - py);
    if (d < near) { near = d; name = text(); x = q; y = r - up; }
  };
  for (const z of s.map.zones) look(z.x, z.z, toMapY(m, z.z) - letterY(p, m, z) + (LETTER / 2 + 6) * k, () => z.label);
  for (const v of s.world.vehicles.values()) if (v.alive && v !== mine && v.team === team) look(v.pos.x, v.pos.z, 12 * k, () => `${v.name}, ${getDef(v.defId).short}`);
  for (const n of notes) if (n.foe) look(n.x, n.z, 16 * k, () => `${getDef(n.foe!.def).short}, ${Math.round(n.age)} s ago`);
  if (!name) return;
  const half = p.width(name, T.t6) / 2 + 4 * k;
  mapText(p, m, name, clamp(x, m.x + half, m.x + m.size - half), Math.max(y, m.y + 20 * k), T.t6);
}
export function drawMapSelf(p: Pen, m: MapView, v: VehicleState, viewX: number, viewZ: number, fov: number, size: number, open = 9): void {
  const { k } = p, x = clamp(toMapX(m, v.pos.x), m.x + 4, m.x + m.size - 4), y = clamp(toMapY(m, v.pos.z), m.y + 4, m.y + m.size - 4), night = m.style === 'night';
  const look = Math.atan2(viewZ, viewX), len = m.size * 0.24;
  p.path.start();
  p.path.bow(x, y, len / 2, look - fov / 2, look + fov / 2);
  p.path.stroke(night ? 'rgba(244,241,234,.2)' : 'rgba(38,35,29,.12)', len);
  if (open < 1.2) {
    p.path.start();
    p.path.bow(x, y, (14 + 60 * (1 - open / 1.2)) * k, 0, 7);
    p.ink(C.signal, 2, 2);
  }
  p.path.start(x, y, -heading(v) + Math.PI / 2);
  p.path.move(size, 0);
  p.path.to(-size * 0.84, size * 0.74);
  p.path.to(-size * 0.4, 0);
  p.path.to(-size * 0.84, -size * 0.74);
  p.path.close();
  p.path.stroke(C.ink, 3 * k);
  p.path.fill('#ffffff');
}
