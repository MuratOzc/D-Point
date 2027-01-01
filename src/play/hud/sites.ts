import { clamp } from '../../core/math.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Guidance, Need } from './approach.ts';
import { fallingNuke } from './bombs.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { centred, inField, km } from './markers.ts';
import { pin } from './marks.ts';
import { T, type Pen } from './pen.ts';
import { spot, toScreen, type Spot } from './project.ts';
import type { Room } from './small.ts';
import { phrase, told } from '../../words/index.ts';

export interface Lanes { left: number; right: number; top: number; bottom: number; sideTop: number; sideBottom: number; lowLeft: number; lowRight: number; }
export type Edge = 'left' | 'right' | 'top' | 'bottom';
export interface Place { x: number; y: number; edge: Edge; }

/** Where on the rim of the screen the way to an unseen place is shown. Behind counts as to the side, straight below as below. `focal` is the distance of the picture in pixels. */
export function rimSpot(at: Spot, w: number, h: number, focal: number, l: Lanes): Place {
  const far = Math.abs(at.depth), ex = (at.x - w / 2) * far, dy = (at.y - h / 2) * far, dx = at.depth < 0 ? (ex < 0 ? -1 : 1) * Math.hypot(ex, far * focal) : ex;
  const tx = dx ? ((dx > 0 ? l.right : l.left) - w / 2) / dx : Infinity, ty = dy ? ((dy > 0 ? l.bottom : l.top) - h / 2) / dy : Infinity;
  if (tx <= ty) return { x: dx > 0 ? l.right : l.left, y: clamp(h / 2 + dy * tx, l.sideTop, Math.max(l.sideTop, l.sideBottom)), edge: dx > 0 ? 'right' : 'left' };
  return { x: clamp(w / 2 + dx * ty, l.lowLeft, l.lowRight), y: dy > 0 ? l.bottom : l.top, edge: dy > 0 ? 'bottom' : 'top' };
}
/** Moves a place along its rim until it is clear of those already there. */
export function clearOf(q: Place, used: readonly Place[], gap: number, l: Lanes): Place {
  const upright = q.edge === 'left' || q.edge === 'right', mine = used.filter((u) => u.edge === q.edge).map((u) => (upright ? u.y : u.x)), from = upright ? q.y : q.x, lo = upright ? l.sideTop : l.lowLeft, hi = upright ? l.sideBottom : l.lowRight;
  for (let n = 0; n < 9; n++) for (const s of n ? [1, -1] : [0]) {
    const to = from + s * n * gap * 0.5;
    if (to < lo - 0.5 || (to > hi + 0.5 && n) || mine.some((u) => Math.abs(u - to) < gap - 0.5)) continue;
    return upright ? { ...q, y: to } : { ...q, x: to };
  }
  return upright ? { ...q, y: Math.max(...mine, from) + gap } : { ...q, x: Math.max(...mine, from) + gap };
}

export function lanes(p: Pen, low: number): Lanes {
  const { w, h, r, edge } = p, sideTop = Math.max(26 * r, low ? low + 4 * r : 0);
  return { left: edge + 6.4 * r, right: w - edge - 6.4 * r, top: 15.5 * r, bottom: h - 23 * r, sideTop, sideBottom: Math.max(sideTop, h - 48 * r), lowLeft: w / 2 - 34 * r, lowRight: w / 2 + 34 * r };
}

const REASON: Record<Need, string> = { fuel: 'Fuel low', damage: 'Damaged', ammo: 'Out of ammunition', stores: 'Nothing left to drop' };
const at = spot();
function fieldBoard(p: Pen, x: number, y: number, s: number, color: string) {
  p.rect(x - s / 2, y - s / 2, s, s, color);
  p.path.start();
  p.path.move(x - s * 0.3, y + s * 0.34); p.path.to(x - s * 0.1, y - s * 0.34); p.path.to(x + s * 0.1, y - s * 0.34); p.path.to(x + s * 0.3, y + s * 0.34); p.path.close();
  p.path.fill(C.ink);
  p.c.fillStyle = color;
  for (const [q, l] of [[-0.24, 0.1], [-0.04, 0.13], [0.18, 0.16]] as const) p.c.fillRect(x - s * 0.025, y + s * q, s * 0.05, s * l);
}
function strikeBoard(p: Pen, x: number, y: number, s: number, color: string) {
  p.rect(x - s / 2, y - s / 2, s, s, color);
  p.path.stamp(`strike${s.toFixed(2)}`, x, y, [-s / 2, -s / 2, s / 2, s / 2], (q) => { q.beginPath(); trefoil(q, s); q.fillStyle = C.ink; q.fill(); });
}
function trefoil(c: CanvasRenderingContext2D, s: number) {
  c.arc(0, 0, s * 0.07, 0, 7);
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3 + Math.PI / 3; c.moveTo(Math.cos(a - 0.52) * s * 0.13, Math.sin(a - 0.52) * s * 0.13); c.arc(0, 0, s * 0.4, a - 0.52, a + 0.52); c.arc(0, 0, s * 0.13, a + 0.52, a - 0.52, true); c.closePath(); }
}
const TURN: Record<Edge, number> = { right: 0, bottom: Math.PI / 2, left: Math.PI, top: -Math.PI / 2 };

const ABOVE_M = 8, FIELD_NEAR_M = 1000;
export function drawSites(p: Pen, f: HudFrame, home: Guidance | null, nuke: Feeds['nuke'], low = 0, room: Room['sites'] | null = null): void {
  const { session: s, camera } = f, { k, r, w, h, c } = p, from = f.vehicle?.pos ?? camera.position, optic = f.view === 'sight' || f.view === 'binocular' || f.view === 'bombsight', air = f.def?.kind === 'air', l = room ?? lanes(p, low), size = room ? 24 : (optic ? 3.4 : 4) * r, used: Place[] = [], label = room ? 13.2 / k : T.t6;
  const mark = (wx: number, wy: number, wz: number, note: string | null, board: (x: number, y: number, out: boolean) => void) => {
    toScreen(camera, w, h, wx, wy, wz, at);
    const seen = at.depth > 1 && at.x > (optic ? size : room ? l.left : 6.4 * r) && at.x < (optic ? w - size : room ? l.right : w - 6.4 * r) && at.y > size * 1.6 && at.y < h - size;
    if (optic && (!seen || !inField(f, at.x, at.y))) return;
    const q = seen ? null : clearOf(rimSpot(at, w, h, f.pxPerMrad * 1000, l), used, size * 1.9, l), x = q?.x ?? at.x, y = q?.y ?? at.y - size * 0.7, open = centred(p, x, y);
    if (optic && open < 0.02) return;
    c.globalAlpha = q ? 0.85 : optic ? open : 0.4 + 0.6 * open;
    board(x, y, !!q);
    if (!q) for (const edge of ['left', 'right'] as const) if (Math.abs(x - l[edge]) < size * 1.4) used.push({ x, y, edge });
    if (q) {
      used.push(q);
      const side = size * 0.74;
      p.path.start(x, y, TURN[q.edge]);
      p.path.move(side + size * 0.3, 0); p.path.to(side, -size * 0.26); p.path.to(side, size * 0.26); p.path.close();
      p.path.fill(C.paper);
    }
    const far = km(air ? Math.hypot(wx - from.x, wy - from.y, wz - from.z) : Math.hypot(wx - from.x, wz - from.z)), under = q?.edge === 'bottom' ? y - size * 0.72 - 24 * k : y + size * 0.78, tell = (text: string, top: number) => { const tw = p.width(text, label), high = 21 * k; p.plate(x - tw / 2 - 5 * k, top, tw + 10 * k, high, 'rgba(14,17,19,.6)'); p.text(text, x, top + 16.4 * k, label, C.paper, 0, 'text', 0); };
    tell(note && !q ? `${note}, ${far}` : far, under);
    c.globalAlpha = 1;
  };
  if (home?.leg !== 'final' && home?.leg !== 'flare') for (const z of s.world.zones) if (air || !f.vehicle || Math.hypot(z.x - from.x, z.z - from.z) > z.radius) mark(z.x, s.map.height(z.x, z.z) + (air ? 0 : ABOVE_M), z.z, null, (x, y, out) => pin(p, z, x, y, size, !out, true));
  if (home && (home.leg === 'stray' || ((home.leg === 'home' || home.leg === 'final') && home.dist > FIELD_NEAR_M))) {
    const a = s.map.spawns[f.me.team].airfield;
    mark(a.x, s.map.height(a.x, a.z), a.z, home.need ? told(REASON[home.need]) : phrase`Airfield`, (x, y) => fieldBoard(p, x, y, size, teamColor(f.me.team)));
  }
  const carrier = nuke && nuke.stage !== 'detonated' ? (nuke.stage === 'released' ? fallingNuke(s.world) : nuke.vehicleId === null || nuke.vehicleId === f.vehicle?.id ? null : s.world.vehicles.get(nuke.vehicleId)) : null;
  if (nuke && carrier) mark(carrier.pos.x, carrier.pos.y + 14, carrier.pos.z, nuke.stage === 'released' ? phrase`Bomb` : phrase`Nuclear bomber`, (x, y) => strikeBoard(p, x, y, size, teamColor(nuke.team)));
}
