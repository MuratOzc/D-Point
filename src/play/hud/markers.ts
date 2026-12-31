import { clamp } from '../../core/math.ts';
import { getDef } from '../../content/index.ts';
import type { HudFrame } from './frame.ts';
import { fieldRadius } from './sight.ts';
import { drawKind, kindOf } from './glyphs.ts';
import { unit } from './marks.ts';
import { NOTE_S, callMark, noteAlpha, type MapNote } from './map/mapDraw.ts';
import { C, teamColor } from '../../view/colours.ts';
import { T, type Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';

const at = spot(), UNIT_REM = 1.7;
export const km = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
export const centred = (p: Pen, x: number, y: number): number => clamp((Math.hypot(x - p.w / 2, y - p.h / 2) - 40 * p.k) / (90 * p.k), 0, 1);
export const field = (f: HudFrame): number => ((f.view === 'sight' || f.view === 'bombsight') && f.def?.era === 'ww2' ? fieldRadius(f.width, f.height) * 0.97 : Infinity);
export const inField = (f: HudFrame, x: number, y: number): boolean => {
  if ((f.view === 'sight' || f.view === 'bombsight') && f.def?.era === 'ww2') return Math.hypot(x - f.width / 2, y - f.height / 2) <= fieldRadius(f.width, f.height) * 0.97;
  if (f.view === 'sight' && f.def?.era === 'modern') return Math.abs(x - f.width / 2) <= f.height * (8 / 9) - 8;
  if (f.view === 'bombsight') return Math.abs(x - f.width / 2) <= fieldRadius(f.width, f.height);
  return true;
};

const names: { x: number; y: number; half: number }[] = [];
export function drawTeams(p: Pen, f: HudFrame): void {
  const { session: s, camera, me } = f, { k, r, w, h } = p, optic = f.view === 'sight' || f.view === 'binocular' || f.view === 'bombsight', flying = f.def?.kind === 'air', size = UNIT_REM * r;
  names.length = 0;
  for (const v of s.world.vehicles.values()) {
    if (!v.alive || v.id === (f.vehicle ?? f.ride)?.id || v.team !== me.team) continue;
    const hov = f.hovered?.id === v.id, def = getDef(v.defId);
    toScreen(camera, w, h, v.pos.x, v.pos.y + (def.kind === 'air' ? def.dims[1] * 0.6 : def.dims[1] + 0.7), v.pos.z, at);
    if (at.depth < 3 || at.x < -40 || at.y < -20 || at.x > w + 40 || at.y > h + 20 || !inField(f, at.x, at.y)) continue;
    const dist = camera.position.distanceTo(v.pos), near = clamp(1.15 - dist / (def.kind === 'air' ? 7000 : 2600), 0.35, 1), { x, y } = at, half = p.width(v.name, T.t6) / 2 + 3 * k, over = y - 22 * k;
    const named = !hov && !optic && dist < 700 && !names.some((n) => Math.abs(n.x - x) < n.half + half && Math.abs(n.y - over) < 18 * k), under = hov ? `${def.short}${flying ? `, ${km(dist)}` : ''}` : '', reach = Math.max(hov || named ? half : 0, under ? p.width(under, T.t6, 'slim') / 2 + 3 * k : 0, size);
    if (named) names.push({ x, y: over, half });
    p.aroundPlates(x - reach, y - (hov ? 56 : 38) * k, reach * 2, (hov ? 64 : 46) * k, () => {
      p.c.globalAlpha = hov ? 1 : Math.max(0.6, near) * (0.35 + 0.65 * centred(p, x, y));
      unit(p, x, y - 9 * k, size, v.team);
      drawKind(p, kindOf(def), x, y - 9 * k, size * 0.84, C.ink);
      if (hov) { p.text(v.name, x, y - 40 * k, T.t6, teamColor(v.team), 0); p.text(under, x, y - 22 * k, T.t6, C.paper, 0, 'slim'); } else if (named) p.text(v.name, x, over, T.t6, teamColor(v.team), 0);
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
    c.globalAlpha = noteAlpha(n) * (0.7 + 0.3 * centred(p, at.x, at.y));
    unit(p, at.x, at.y - 9 * k, UNIT_REM * r, n.team);
    drawKind(p, kindOf(def), at.x, at.y - 9 * k, UNIT_REM * r * 0.84, C.ink);
    if (Math.hypot(at.x - w / 2, at.y - h / 2) < AIMED_REM * r) p.text(`${def.short}, ${km(Math.hypot(n.x - from.x, n.foe!.y - from.y, n.z - from.z))}`, at.x, at.y - 27 * k, T.t6, teamColor(n.team), 0);
    c.globalAlpha = 1;
  }
}
