import { clamp } from '../../core/math.ts';
import { getDef } from '../../content/index.ts';
import type { HudFrame } from './frame.ts';
import { fieldRadius } from './sight.ts';
import { drawSkull } from './glyphs.ts';
import { unit } from './marks.ts';
import { NOTE_S, callMark, noteAlpha, type MapNote } from './map/mapDraw.ts';
import { C, teamColor } from '../../view/colours.ts';
import { T, type Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';

const at = spot(), ALLY_REM = 0.55, HOVERED_REM = 0.8, FOE_REM = 0.85, SKULL_REM = 1.7, ALLY_ALPHA = 0.3;
export const km = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
export const centred = (p: Pen, x: number, y: number): number => clamp((Math.hypot(x - p.w / 2, y - p.h / 2) - 40 * p.k) / (90 * p.k), 0, 1);
export const field = (f: HudFrame): number => ((f.view === 'sight' || f.view === 'bombsight') && f.def?.era === 'ww2' ? fieldRadius(f.width, f.height) * 0.97 : Infinity);
export const inField = (f: HudFrame, x: number, y: number): boolean => {
  if ((f.view === 'sight' || f.view === 'bombsight') && f.def?.era === 'ww2') return Math.hypot(x - f.width / 2, y - f.height / 2) <= fieldRadius(f.width, f.height) * 0.97;
  if (f.view === 'sight' && f.def?.era === 'modern') return Math.abs(x - f.width / 2) <= f.height * (8 / 9) - 8;
  if (f.view === 'bombsight') return Math.abs(x - f.width / 2) <= fieldRadius(f.width, f.height);
  return true;
};

export function drawTeams(p: Pen, f: HudFrame): void {
  const { session: s, camera, me } = f, { k, r, w, h } = p, flying = f.def?.kind === 'air';
  for (const v of s.world.vehicles.values()) {
    if (!v.alive || v.id === (f.vehicle ?? f.ride)?.id || v.team !== me.team) continue;
    const hov = f.hovered?.id === v.id, size = (hov ? HOVERED_REM : ALLY_REM) * r, def = getDef(v.defId);
    toScreen(camera, w, h, v.pos.x, v.pos.y + (def.kind === 'air' ? def.dims[1] * 0.6 : def.dims[1] + 0.7), v.pos.z, at);
    if (at.depth < 3 || at.x < -40 || at.y < -20 || at.x > w + 40 || at.y > h + 20 || !inField(f, at.x, at.y)) continue;
    const dist = camera.position.distanceTo(v.pos), { x, y } = at;
    const label = !hov ? '' : flying ? `${v.name}, ${km(dist)}` : v.name, reach = Math.max(label ? p.width(label, T.t6) / 2 + 3 * k : 0, size);
    p.aroundPlates(x - reach, y - (hov ? 32 : 14) * k, reach * 2, (hov ? 36 : 18) * k, () => {
      p.c.globalAlpha = hov ? 0.7 : ALLY_ALPHA * (0.35 + 0.65 * centred(p, x, y));
      unit(p, x, y - 5 * k, size, v.team);
      if (hov) p.text(label, x, y - 15 * k, T.t6, teamColor(v.team), 0);
      p.c.globalAlpha = 1;
    });
  }
}
export function drawPings(p: Pen, f: HudFrame, notes: readonly MapNote[]): void {
  const { k, w, h, c } = p, from = f.vehicle?.pos ?? f.camera.position;
  for (const n of notes) {
    if (n.kind !== 'ping') continue;
    toScreen(f.camera, w, h, n.x, f.session.map.height(n.x, n.z) + 0.5, n.z, at);
    if (at.depth < 1 || at.x < 0 || at.x > w || at.y < 0 || at.y > h || !inField(f, at.x, at.y)) continue;
    c.globalAlpha = noteAlpha(n) * (0.4 + 0.6 * centred(p, at.x, at.y));
    callMark(p, at.x, at.y, 26 * k);
    p.text(km(Math.hypot(n.x - from.x, n.z - from.z)), at.x, at.y + 18 * k, T.t6, C.paper, 0);
    c.globalAlpha = 1;
  }
}
export function drawSkulls(p: Pen, f: HudFrame, notes: readonly MapNote[]): void {
  const { k, r, w, h, c } = p;
  for (const n of notes) {
    if (n.kind !== 'dead' || n.y! > f.session.map.height(n.x, n.z) + 30) continue;
    toScreen(f.camera, w, h, n.x, n.y! + 3, n.z, at);
    if (at.depth < 3 || at.x < 0 || at.x > w || at.y < 0 || at.y > h || !inField(f, at.x, at.y)) continue;
    c.globalAlpha = noteAlpha(n) * (0.55 + 0.45 * centred(p, at.x, at.y));
    drawSkull(p, at.x, at.y - 9 * k, SKULL_REM * r);
    c.globalAlpha = 1;
  }
}
const MARKS = 6, AIMED_REM = 5;
const shown: MapNote[] = [];
export function drawFoeMarks(p: Pen, f: HudFrame, notes: readonly MapNote[]): void {
  const { k, r, w, h, c } = p, from = f.vehicle?.pos ?? f.camera.position, first = (n: MapNote) => n.age + (n.by === f.me.id ? 0 : NOTE_S.hit);
  shown.length = 0;
  for (const n of notes) if (n.foe && n.foe.y < f.session.map.height(n.x, n.z) + 30) shown.push(n);
  shown.sort((a, b) => first(a) - first(b));
  let left = MARKS;
  for (const n of shown) {
    if (left <= 0) return;
    const def = getDef(n.foe!.def);
    toScreen(f.camera, w, h, n.x, n.foe!.y + def.dims[1] + 0.8, n.z, at);
    if (at.depth < 3 || at.x < 0 || at.x > w || at.y < 0 || at.y > h || !inField(f, at.x, at.y)) continue;
    left--;
    c.globalAlpha = noteAlpha(n) * (0.55 + 0.45 * centred(p, at.x, at.y));
    unit(p, at.x, at.y - 6 * k, FOE_REM * r, n.team);
    if (Math.hypot(at.x - w / 2, at.y - h / 2) < AIMED_REM * r) p.text(`${def.short}, ${km(Math.hypot(n.x - from.x, n.foe!.y - from.y, n.z - from.z))}`, at.x, at.y - 19 * k, T.t6, teamColor(n.team), 0);
    c.globalAlpha = 1;
  }
}
