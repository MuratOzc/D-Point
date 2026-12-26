import { clamp } from '../../core/math.ts';
import { getDef } from '../../content/index.ts';
import type { Guidance, Need } from './approach.ts';
import { fallingNuke } from './bombs.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { fieldRadius } from './sight.ts';
import type { Room } from './small.ts';
import { drawMark, foeArrow } from './glyphs.ts';
import { NOTE_S, callMark, noteAlpha, siteBoard, type MapNote } from './map/mapDraw.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';

const at = spot();
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
const centred = (p: Pen, x: number, y: number) => clamp((Math.hypot(x - p.w / 2, y - p.h / 2) - 50 * p.k) / (110 * p.k), 0, 1);

const field = (f: HudFrame) => ((f.view === 'sight' || f.view === 'bombsight') && f.def?.era === 'ww2' ? fieldRadius(f.width, f.height) * 0.97 : Infinity);

const names: { x: number; y: number; half: number }[] = [];
export function drawTeams(p: Pen, f: HudFrame): void {
  const { session: s, camera, me } = f, { k, w, h } = p, optic = f.view === 'sight' || f.view === 'binocular' || f.view === 'bombsight', flying = f.def?.kind === 'air', lim = field(f);
  names.length = 0;
  for (const v of s.world.vehicles.values()) {
    if (!v.alive || v.id === (f.vehicle ?? f.ride)?.id || v.team !== me.team) continue;
    const hov = f.hovered?.id === v.id, def = getDef(v.defId);
    toScreen(camera, w, h, v.pos.x, v.pos.y + (def.kind === 'air' ? def.dims[1] * 0.6 : def.dims[1] + 0.7), v.pos.z, at);
    if (at.depth < 3 || at.x < -40 || at.y < -20 || at.x > w + 40 || at.y > h + 20 || Math.hypot(at.x - w / 2, at.y - h / 2) > lim) continue;
    const dist = camera.position.distanceTo(v.pos), near = clamp(1.15 - dist / (def.kind === 'air' ? 7000 : 2600), 0.35, 1), size = (hov ? 19 : 15) * k;
    const fade = hov ? 1 : Math.max(0.6, near) * (0.35 + 0.65 * centred(p, at.x, at.y));
    const { x, y } = at, half = p.width(v.name, hov ? 15 : 13) / 2 + 3 * k, over = y - 22 * k, named = !hov && !optic && dist < 700 && !names.some((n) => Math.abs(n.x - x) < n.half + half && Math.abs(n.y - over) < 14 * k), reach = hov ? Math.max(half, p.width(def.short, 13) / 2 + 3 * k, 40 * k) : named ? Math.max(half, size) : size;
    if (named) names.push({ x, y: over, half });
    p.aroundPlates(x - reach, y - (hov ? 58 : 38) * k, reach * 2, (hov ? 76 : 42) * k, () => {
      p.c.globalAlpha = fade;
      drawMark(p, def.cls, x, y - 10 * k, size, teamColor(v.team));
      if (hov) {
        p.text(v.name, x, y - 40 * k, 15, teamColor(v.team), 0);
        p.text(def.short, x, y - 24 * k, 13, C.paper, 0);
        if (flying) p.text(km(dist), x, y + 11 * k, 13, C.paper, 0);
      } else if (named) p.text(v.name, x, over, 13, teamColor(v.team), 0);
      p.c.globalAlpha = 1;
    });
  }
}
const REASON: Record<Need, string> = { fuel: 'Fuel low', damage: 'Damaged', ammo: 'Out of ammunition', stores: 'Nothing left to drop' };
function fieldBoard(p: Pen, x: number, y: number, s: number, color: string) {
  const { c } = p;
  p.rect(x - s / 2, y - s / 2, s, s, 'rgba(12,16,14,.78)');
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.4, s * 0.07);
  c.strokeRect(x - s / 2, y - s / 2, s, s);
  p.path.start();
  p.path.move(x - s * 0.3, y + s * 0.34); p.path.to(x - s * 0.1, y - s * 0.34); p.path.to(x + s * 0.1, y - s * 0.34); p.path.to(x + s * 0.3, y + s * 0.34); p.path.close();
  p.path.fill(C.paper);
  c.fillStyle = C.ink;
  for (const [q, l] of [[-0.24, 0.1], [-0.04, 0.13], [0.18, 0.16]] as const) c.fillRect(x - s * 0.025, y + s * q, s * 0.05, s * l);
}
function strikeBoard(p: Pen, x: number, y: number, s: number, color: string) {
  const { c } = p;
  p.rect(x - s / 2, y - s / 2, s, s, color);
  c.strokeStyle = C.halo;
  c.lineWidth = Math.max(1.4, s * 0.06);
  c.strokeRect(x - s / 2, y - s / 2, s, s);
  p.path.stamp(`strike${s.toFixed(2)}`, x, y, [-s / 2, -s / 2, s / 2, s / 2], (q) => { q.beginPath(); trefoil(q, 0, 0, s); q.fillStyle = C.ink; q.fill(); });
}
function trefoil(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.arc(x, y, s * 0.07, 0, 7);
  for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3 + Math.PI / 3; c.moveTo(x + Math.cos(a - 0.52) * s * 0.13, y + Math.sin(a - 0.52) * s * 0.13); c.arc(x, y, s * 0.4, a - 0.52, a + 0.52); c.arc(x, y, s * 0.13, a + 0.52, a - 0.52, true); c.closePath(); }
}
export function drawSites(p: Pen, f: HudFrame, home: Guidance | null, nuke: Feeds['nuke'], low0 = 0, room: Room['sites'] | null = null): void {
  const { session: s, camera } = f, { k, w, h, c } = p, from = f.vehicle?.pos ?? camera.position, optic = f.view === 'sight' || f.view === 'binocular' || f.view === 'bombsight';
  const mx = room?.side ?? 54 * k, high = room?.top ?? h * 0.3, top = 118 * k, low = h - 190 * k, size = (optic ? 19 : 23) * k, row = size + 26 * k, taken: Record<number, number[]> = { [-1]: [], 1: [] };
  const mark = (wx: number, wy: number, wz: number, board: (x: number, y: number) => void, note: string | null) => {
    toScreen(camera, w, h, wx, wy, wz, at);
    let { x, y } = at;
    const behind = at.depth < 0, out = behind || x < mx || x > w - mx, side = x < w / 2 ? -1 : 1;
    if (optic && (out || Math.hypot(x - w / 2, y - h / 2) > field(f))) return;
    if (out) {
      x = side < 0 ? mx : w - mx;
      y = clamp(behind ? h * 0.46 : y, high, Math.max(high, h * 0.56));
      if (side < 0 && low0) y = Math.max(y, low0 + size * 0.5 + 8 * k);
      const used = taken[side];
      for (let near = used.find((u) => Math.abs(u - y) < row - 0.01); near !== undefined; near = used.find((u) => Math.abs(u - y) < row - 0.01)) y = near + row;
      used.push(y);
      p.path.start();
      p.path.move(x + side * (size * 0.95), y);
      p.path.to(x + side * (size * 0.68), y - size * 0.24);
      p.path.to(x + side * (size * 0.68), y + size * 0.24);
      p.path.fill(C.paper);
    } else y = clamp(y, top, low);
    const seen = centred(p, x, y);
    if (optic && seen < 0.02) return;
    c.globalAlpha = (out ? 0.8 : 0.92) * (optic ? seen : 0.25 + 0.75 * seen);
    board(x, y);
    p.text(km(Math.hypot(wx - from.x, wz - from.z)), x, y + size * 0.5 + 15 * k, 13, C.paper, 0);
    p.back(x - 27 * k, y + size * 0.5 + 3 * k, 54 * k, 17 * k);
    if (note) {
      const nw = p.width(note, 14), nx = out ? x + (side * size) / 2 : x;
      p.text(note, nx, y + size * 0.5 + 33 * k, 14, C.signal, out ? side : 0);
      p.back(nx - (out ? (side > 0 ? nw : 0) : nw / 2) - 6 * k, y + size * 0.5 + 20 * k, nw + 12 * k, 18 * k);
    }
    c.globalAlpha = 1;
  };
  for (const z of s.world.zones) mark(z.x, s.map.height(z.x, z.z) + 26, z.z, (x, y) => siteBoard(p, z, x, y, size, true), null);
  if (home && (home.leg === 'home' || home.leg === 'stray')) {
    const a = s.map.spawns[f.me.team].airfield;
    mark(a.x, s.map.height(a.x, a.z) + 26, a.z, (x, y) => fieldBoard(p, x, y, size * 1.15, teamColor(f.me.team)), home.need ? REASON[home.need] : 'Airfield');
  }
  const carrier = nuke && nuke.stage !== 'detonated' ? (nuke.stage === 'released' ? fallingNuke(s.world) : nuke.vehicleId === null || nuke.vehicleId === f.vehicle?.id ? null : s.world.vehicles.get(nuke.vehicleId)) : null;
  if (nuke && carrier) mark(carrier.pos.x, carrier.pos.y + 14, carrier.pos.z, (x, y) => strikeBoard(p, x, y, size * 1.2, teamColor(nuke.team)), nuke.stage === 'released' ? 'Bomb' : 'Nuclear bomber');
}
export function drawPings(p: Pen, f: HudFrame, notes: readonly MapNote[]): void {
  const { k, w, h, c } = p, from = f.vehicle?.pos ?? f.camera.position, lim = field(f);
  for (const n of notes) {
    if (n.kind !== 'ping') continue;
    toScreen(f.camera, w, h, n.x, f.session.map.height(n.x, n.z) + 0.5, n.z, at);
    if (at.depth < 1 || at.x < 0 || at.x > w || at.y < 0 || at.y > h || Math.hypot(at.x - w / 2, at.y - h / 2) > lim) continue;
    c.globalAlpha = noteAlpha(n) * (0.4 + 0.6 * centred(p, at.x, at.y));
    callMark(p, at.x, at.y, 26 * k);
    p.text(km(Math.hypot(n.x - from.x, n.z - from.z)), at.x, at.y + 16 * k, 13, C.paper, 0);
    c.globalAlpha = 1;
  }
}
export const ARROWS = 6;
const shown: MapNote[] = [], wide: { x: number; y: number }[] = [];
export function drawFoeMarks(p: Pen, f: HudFrame, notes: readonly MapNote[]): void {
  const { k, w, h, c } = p, lim = field(f), from = f.vehicle?.pos ?? f.camera.position, first = (n: MapNote) => n.age + (n.by === f.me.id ? 0 : NOTE_S.hit);
  shown.length = wide.length = 0;
  for (const n of notes) if (n.foe && n.foe.y < f.session.map.height(n.x, n.z) + 30) shown.push(n);
  shown.sort((a, b) => first(a) - first(b));
  let left = ARROWS;
  for (const n of shown) {
    if (left <= 0) return;
    toScreen(f.camera, w, h, n.x, n.foe!.y + getDef(n.foe!.def).dims[1] + 0.8, n.z, at);
    if (at.depth < 3 || at.x < 0 || at.x > w || at.y < 0 || at.y > h || Math.hypot(at.x - w / 2, at.y - h / 2) > lim) continue;
    left--;
    const s = 12 * k, y = at.y - 3 * k, far = km(Math.hypot(n.x - from.x, n.foe!.y - from.y, n.z - from.z));
    c.globalAlpha = noteAlpha(n) * (0.6 + 0.4 * centred(p, at.x, at.y));
    foeArrow(p, at.x, y, s, teamColor(n.team), n.kind === 'hit');
    if (!wide.some((o) => Math.abs(o.x - at.x) < 50 * k && Math.abs(o.y - y) < 18 * k)) p.text(far, at.x, y - s - 6 * k, 13, C.paper, 0);
    wide.push({ x: at.x, y });
    c.globalAlpha = 1;
  }
}
