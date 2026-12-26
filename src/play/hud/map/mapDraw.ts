import { clamp } from '../../../core/math.ts';
import type { GameSession } from '../../../battle/session.ts';
import type { Team, VehicleId } from '../../../core/types/ids.ts';
import type { VehicleState, ZoneState } from '../../../core/types/state.ts';
import { getDef } from '../../../content/index.ts';
import { ARTY, SPOT_S } from '../../../battle/match/consts.ts';
import type { Feeds } from '../feeds.ts';
import { drawMark, foeArrow } from '../glyphs.ts';
import { mapImage, type MapStyle } from './mapImage.ts';
import { C, TEAM_INK, teamColor } from '../../../view/colours.ts';
import { cue, type Pen } from '../pen.ts';

export interface MapView { x: number; y: number; size: number; cx: number; cz: number; half: number; style: MapStyle; }
export interface MapNote { x: number; z: number; age: number; kind: 'ping' | 'artillery' | 'spotted' | 'hit'; team: Team; by: string; r?: number; foe?: { id: number; def: VehicleId; y: number }; }
export const NOTE_S: Record<MapNote['kind'], number> = { ping: 10, artillery: ARTY.delayS + ARTY.overS, spotted: SPOT_S, hit: SPOT_S };
export const noteAlpha = (n: MapNote): number => (n.foe ? clamp((NOTE_S[n.kind] - n.age) / 13, 0, 1) ** 0.6 : clamp((NOTE_S[n.kind] - n.age) / 1.5, 0, 1));

export const mapTeam = (style: MapStyle, t: Team | null): string => (style === 'sheet' ? (t ? TEAM_INK[t] : '#26231d') : teamColor(t));
export const toMapX = (m: MapView, x: number): number => m.x + ((x - m.cx) / m.half * 0.5 + 0.5) * m.size;
export const toMapY = (m: MapView, z: number): number => m.y + ((z - m.cz) / m.half * 0.5 + 0.5) * m.size;

export function foeBar(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  c.fillStyle = C.halo;
  c.fillRect(x - s / 2 - 1, y + s * 0.12 - 1, s + 2, s * 0.13 + 2);
  c.fillStyle = color;
  c.fillRect(x - s / 2, y + s * 0.12, s, s * 0.13);
}
export function siteBoard(p: Pen, z: ZoneState, x: number, y: number, s: number, dark: boolean, face = 0.62): void {
  const { c } = p, ctl = clamp(z.control, -1, 1), ink = dark ? C.ink : '#f0eadb', line = z.owner ? (dark ? teamColor(z.owner) : TEAM_INK[z.owner]) : dark ? C.paper : '#26231d';
  c.fillStyle = dark ? 'rgba(12,16,14,.78)' : 'rgba(240,234,219,.9)';
  c.fillRect(x - s / 2, y - s / 2, s, s);
  if (ctl > 0.01) { c.fillStyle = dark ? C.blue : TEAM_INK.blue; c.fillRect(x - s / 2, y - s / 2, s * ctl, s); }
  if (ctl < -0.01) { c.fillStyle = dark ? C.red : TEAM_INK.red; c.fillRect(x + s / 2 + s * ctl, y - s / 2, -s * ctl, s); }
  c.strokeStyle = line;
  c.lineWidth = Math.max(1.4, s * 0.07);
  c.strokeRect(x - s / 2, y - s / 2, s, s);
  if (z.owner && z.owner === cue.foe) foeBar(c, x, y + s * 0.5, s, line);
  const solid = Math.abs(ctl) > 0.55;
  p.text(z.id, x, y + s * face * 0.36, (s * face) / p.k * 1.02, solid ? ink : dark ? C.paper : '#26231d', 0, 'head', 0);
}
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
export function drawMapSites(p: Pen, m: MapView, zones: readonly ZoneState[]): void {
  const s = LETTER * p.k, b = s * 0.7;
  for (const z of zones) siteBoard(p, z, clamp(toMapX(m, z.x), m.x + b, m.x + m.size - b), clamp(letterY(p, m, z), m.y + b, m.y + m.size - b), s, m.style === 'night', 0.76);
}
export function strikeWordY(p: Pen, m: MapView, zones: GameSession['map']['zones'], x: number, y: number, r: number, wide: number): number {
  const { k } = p, tall = (LETTER / 2 + 2) * k, ring = (z: { radius: number }) => (z.radius / (2 * m.half)) * m.size;
  const beside = zones.filter((z) => Math.abs(toMapX(m, z.x) - x) < wide / 2 + Math.max(tall, ring(z)));
  for (const at of [y + r + 14 * k, y - r - 7 * k]) if (!beside.some((z) => at > letterY(p, m, z) - tall && at - 12 * k < toMapY(m, z.z) + ring(z))) return at;
  return Math.min(...beside.map((z) => letterY(p, m, z))) - tall;
}
export function callMark({ c }: Pen, x: number, y: number, tall: number): void {
  const foot = y - tall * 0.27, top = y - tall * 0.95;
  c.beginPath();
  c.moveTo(x - tall * 0.16, top); c.lineTo(x + tall * 0.16, top); c.lineTo(x + tall * 0.08, foot); c.lineTo(x - tall * 0.08, foot); c.closePath();
  c.moveTo(x + tall * 0.13, y);
  c.arc(x, y, tall * 0.13, 0, 7);
  c.strokeStyle = C.ink;
  c.lineWidth = tall * 0.14;
  c.stroke();
  c.fillStyle = C.signal;
  c.fill();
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
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.globalAlpha = left > 0 ? 0.16 : 0.3 + 0.2 * Math.sin(n.age * 14);
  c.fillStyle = c.strokeStyle = mapTeam(m.style, n.team);
  c.fill();
  c.globalAlpha = 1;
  c.lineWidth = 1.5 * k;
  c.stroke();
  if (m.size < 400 * k) return;
  const word = left > 0 ? `Shells in ${Math.ceil(left)} s` : 'Shells falling';
  mapText(p, m, word, x, strikeWordY(p, m, zones, x, y, r, p.width(word, 13)), 13);
}
const taken: number[] = [];
function room(x: number, y: number, gap: number): boolean {
  for (let i = 0; i < taken.length; i += 2) if (Math.abs(taken[i] - x) < gap && Math.abs(taken[i + 1] - y) < gap * 0.8) return false;
  taken.push(x, y);
  return true;
}
function dot({ c, k }: Pen, x: number, y: number, color: string, halo: boolean) {
  c.beginPath();
  c.arc(x, y, 2.4 * k, 0, 7);
  if (halo) { c.strokeStyle = C.halo; c.lineWidth = 2.4 * k; c.stroke(); }
  c.fillStyle = color;
  c.fill();
}
export function drawMapUnits(p: Pen, s: GameSession, m: MapView, mine: VehicleState | null, team: Team, { notes, nuke }: Pick<Feeds, 'notes' | 'nuke'>, unit: number): void {
  const { c, k } = p, w = s.world, night = m.style === 'night', per = m.size / (2 * m.half);
  taken.length = 0;
  if (mine) taken.push(toMapX(m, mine.pos.x), toMapY(m, mine.pos.z));
  for (const z of w.zones) {
    c.beginPath();
    c.arc(toMapX(m, z.x), toMapY(m, z.z), z.radius * per, 0, 7);
    c.strokeStyle = mapTeam(m.style, z.owner);
    c.lineWidth = 1.4 * k;
    c.stroke();
  }
  for (const n of notes) if (n.kind === 'artillery') drawStrike(p, m, n, s.map.zones);
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i], x = toMapX(m, n.x), y = toMapY(m, n.z), col = mapTeam(m.style, n.team);
    if (!n.foe) continue;
    c.globalAlpha = noteAlpha(n);
    if (room(x, y, unit * 0.8)) foeArrow(c, x, y, unit * 0.72, col, n.kind === 'hit', night); else dot(p, x, y, col, night);
    c.globalAlpha = 1;
  }
  for (const v of w.vehicles.values()) {
    if (!v.alive || v === mine || (v.team !== team && v.id !== nuke?.vehicleId)) continue;
    const x = toMapX(m, v.pos.x), y = toMapY(m, v.pos.z), col = mapTeam(m.style, v.team);
    if (x < m.x || y < m.y || x > m.x + m.size || y > m.y + m.size) continue;
    if (!room(x, y, unit)) { dot(p, x, y, col, night); continue; }
    const a = -heading(v) + Math.PI / 2, r = unit * 0.6;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    c.lineTo(x + Math.cos(a) * (r + unit * 0.32), y + Math.sin(a) * (r + unit * 0.32));
    c.strokeStyle = col;
    c.lineWidth = 1.4 * k;
    c.stroke();
    drawMark(c, getDef(v.defId).cls, x, y, unit, col, night);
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
  const half = p.width(name, 15) / 2 + 4 * k;
  mapText(p, m, name, clamp(x, m.x + half, m.x + m.size - half), Math.max(y, m.y + 16 * k), 15);
}
export function drawMapSelf(p: Pen, m: MapView, v: VehicleState, viewX: number, viewZ: number, fov: number, size: number, open = 9): void {
  const { c, k } = p, x = clamp(toMapX(m, v.pos.x), m.x + 4, m.x + m.size - 4), y = clamp(toMapY(m, v.pos.z), m.y + 4, m.y + m.size - 4), night = m.style === 'night';
  const look = Math.atan2(viewZ, viewX), len = m.size * 0.24;
  c.beginPath();
  c.moveTo(x, y);
  c.arc(x, y, len, look - fov / 2, look + fov / 2);
  c.closePath();
  c.fillStyle = night ? 'rgba(240,234,219,.13)' : 'rgba(38,35,29,.12)';
  c.fill();
  if (open < 1.2) {
    c.beginPath();
    c.arc(x, y, (14 + 60 * (1 - open / 1.2)) * k, 0, 7);
    p.ink(C.signal, 2, 2);
  }
  const h = -heading(v) + Math.PI / 2;
  c.save();
  c.translate(x, y);
  c.rotate(h);
  c.beginPath();
  c.moveTo(size, 0);
  c.lineTo(-size * 0.72, size * 0.66);
  c.lineTo(-size * 0.36, 0);
  c.lineTo(-size * 0.72, -size * 0.66);
  c.closePath();
  c.fillStyle = C.signal;
  c.strokeStyle = C.ink;
  c.lineWidth = 3 * k;
  c.stroke();
  c.fill();
  c.restore();
}
