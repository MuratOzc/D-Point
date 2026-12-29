import * as THREE from 'three';
import { clamp, smooth } from '../../core/math.ts';
import type { PlateHit } from '../../core/types/hits.ts';
import { getDef } from '../../content/index.ts';
import { clipTo } from '../gpu/clip.ts';
import { css, INK } from './palette.ts';
import { TONE } from './overlay.ts';
import { judge, type PartBeat, type Story, type Verdict } from './story.ts';
import { RANK } from './turn.ts';
import { capitals, named, phrase, told } from '../../words/index.ts';

const STACK = "Bahnschrift, 'DIN Alternate', 'Barlow Semi Condensed', 'Roboto Condensed', 'Arial Narrow', sans-serif";
const VERDICT_TONE: Record<Verdict['tone'], number> = { kill: INK.destroyed, pen: INK.pass, hold: INK.hold, glance: INK.glance, minor: INK.line };
const num = (v: number) => (v < 10 ? v.toFixed(1) : String(Math.round(v)));
const title = (s: string) => capitals(s.charAt(0)) + s.slice(1);

export interface Pen {
  c: CanvasRenderingContext2D;
  w: number;
  h: number;
  k: number;
}
export type Project = (v: THREE.Vector3) => { x: number; y: number };

function text(p: Pen, s: string, x: number, y: number, px: number, color: string, o: { weight?: number; align?: CanvasTextAlign; halo?: number; alpha?: number; track?: number } = {}) {
  const { c } = p;
  c.font = `${o.weight ?? 400} ${px}px ${STACK}`;
  c.textAlign = o.align ?? 'left';
  c.textBaseline = 'alphabetic';
  c.letterSpacing = `${o.track ?? 0}px`;
  c.globalAlpha = o.alpha ?? 1;
  if (o.halo) {
    c.strokeStyle = css(INK.paper, 0.78);
    c.lineWidth = o.halo;
    c.lineJoin = 'round';
    c.strokeText(s, x, y);
  }
  c.fillStyle = color;
  c.fillText(s, x, y);
  c.globalAlpha = 1;
  return c.measureText(s).width;
}
function line(p: Pen, pts: [number, number][], color: string, width: number, dash: number[] = []) {
  const { c } = p;
  c.beginPath();
  pts.forEach(([x, y], i) => { if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.stroke();
  c.setLineDash([]);
}
function arrow(p: Pen, x: number, y: number, a: number, size: number, color: string) {
  const { c } = p;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x - Math.cos(a - 0.32) * size, y - Math.sin(a - 0.32) * size);
  c.lineTo(x - Math.cos(a + 0.32) * size, y - Math.sin(a + 0.32) * size);
  c.fillStyle = color;
  c.fill();
}

export function drawSection(p: Pen, x: number, y: number, w: number, h: number, hit: PlateHit, f: number, detail: boolean): void {
  if (f <= 0) return;
  const { c, k } = p, ink = css(INK.line), tone = css(TONE[hit.result]);
  const a = clamp(hit.angleDeg, 0, 86) * (Math.PI / 180), sx = x + w * (detail ? 0.45 : 0.44), sy = y + h * 0.56;
  const los = w * clamp(0.2 + a * 0.1, 0.2, 0.34), t = Math.max(los * Math.cos(a), 5 * k);
  const n: [number, number] = [-Math.cos(a), -Math.sin(a)], tau: [number, number] = [-Math.sin(a), Math.cos(a)], L = w + h;
  c.save();
  c.globalAlpha = smooth(0, 0.25, f);
  clipTo(c, c.getTransform().a, x, y, w, h);
  const slab = () => {
    c.beginPath();
    c.moveTo(sx + tau[0] * L, sy + tau[1] * L);
    c.lineTo(sx - tau[0] * L, sy - tau[1] * L);
    c.lineTo(sx - tau[0] * L - n[0] * t, sy - tau[1] * L - n[1] * t);
    c.lineTo(sx + tau[0] * L - n[0] * t, sy + tau[1] * L - n[1] * t);
    c.closePath();
  };
  slab();
  c.fillStyle = css(INK.steel, 0.34);
  c.fill();
  c.save();
  slab();
  c.clip();
  const step = (detail ? 6 : 4.4) * k;
  c.beginPath();
  for (let i = -h; i < w + h; i += step) { c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); }
  c.strokeStyle = css(INK.line, 0.42);
  c.lineWidth = 0.8 * k;
  c.stroke();
  c.restore();
  slab();
  c.strokeStyle = ink;
  c.lineWidth = 1.2 * k;
  c.stroke();

  const nl = Math.min(w * 0.34, h * 0.62);
  line(p, [[sx, sy], [sx + n[0] * nl, sy + n[1] * nl]], css(INK.line, 0.75), 0.9 * k, [6 * k, 2.4 * k, 1.4 * k, 2.4 * k]);
  if (hit.angleDeg > 4) {
    const r = nl * 0.7;
    c.beginPath();
    c.arc(sx, sy, r, Math.PI, Math.PI + a);
    c.strokeStyle = css(INK.line, 0.8);
    c.lineWidth = 0.9 * k;
    c.stroke();
  }
  const ratio = hit.effectiveMm > 0 ? hit.penMm / hit.effectiveMm : 2, go = smooth(0.2, 1, f);
  const lw = (detail ? 4.6 : 3.4) * k, x0 = x + 2 * k;
  line(p, [[x0, sy], [x0 + (sx - x0) * smooth(0, 0.3, f), sy]], tone, lw);
  if (hit.result === 'ricochet') {
    const d: [number, number] = [1, 0], dn = d[0] * n[0], ox = d[0] - 1.6 * dn * n[0], oy = -1.6 * dn * n[1], ol = Math.hypot(ox, oy), reach = w * 0.42 * go;
    line(p, [[sx, sy], [sx + (ox / ol) * reach, sy + (oy / ol) * reach]], tone, lw);
    arrow(p, sx + (ox / ol) * (reach + 7 * k), sy + (oy / ol) * (reach + 7 * k), Math.atan2(oy, ox), 9 * k, tone);
  } else {
    const through = hit.result === 'pen', len = through ? los + w * clamp((ratio - 1) * 0.3, 0.1, 0.24) : los * clamp(ratio, 0.12, 0.9), e = sx + len * go;
    line(p, [[sx, sy], [e, sy]], tone, lw * (through ? 1 : 0.9));
    arrow(p, e + 7 * k, sy, 0, 10 * k, tone);
    if (through && go > 0.7) for (const s of [-0.5, -0.28, 0.24, 0.46]) {
      const q = sx + los, r = w * 0.2 * smooth(0.7, 1, go);
      line(p, [[q, sy], [q + Math.cos(s) * r, sy + Math.sin(s) * r]], css(INK.damaged, 0.8), 1 * k);
    }
  }
  c.restore();
  if (hit.angleDeg > 4) {
    const m = Math.PI + a / 2, r = nl * 0.7 + 10 * k;
    text(p, `${Math.round(hit.angleDeg)}°`, sx + Math.cos(m) * r - 2 * k, sy + Math.sin(m) * r + 2 * k, (detail ? 13 : 11) * k, ink, { align: 'right', halo: 3 * k, alpha: smooth(0.1, 0.4, f), weight: 600 });
  }
  if (detail) {
    const u = -h * 0.3, qx = sx + tau[0] * u, qy = sy + tau[1] * u, ex = qx - n[0] * t, ey = qy - n[1] * t, o = 16 * k;
    line(p, [[qx + n[0] * o, qy + n[1] * o], [qx, qy]], css(INK.line, 0.9), 1 * k);
    line(p, [[ex, ey], [ex - n[0] * o, ey - n[1] * o]], css(INK.line, 0.9), 1 * k);
    arrow(p, qx, qy, Math.atan2(-n[1], -n[0]), 6 * k, ink);
    arrow(p, ex, ey, Math.atan2(n[1], n[0]), 6 * k, ink);
    text(p, `${num(hit.thicknessMm)} mm`, ex - n[0] * (o + 5 * k), ey - n[1] * (o + 5 * k) + 4 * k, 13 * k, ink, { weight: 600, halo: 3 * k, alpha: smooth(0.2, 0.5, f) });
  }
}

export function drawBalance(p: Pen, x: number, y: number, w: number, hit: PlateHit, f: number, big: boolean): void {
  const { c, k } = p, max = Math.max(hit.penMm, hit.effectiveMm, 1), px = (big ? 13 : 10.5) * k, row = (big ? 24 : 15) * k, bh = (big ? 9 : 6) * k, lab = (big ? 92 : 42) * k, tail = (big ? 60 : 44) * k;
  const rows: [string, number, number][] = [[big ? phrase`Penetration` : phrase`Pen`, hit.penMm, TONE[hit.result]], [big ? phrase`Armour` : phrase`Armour`, hit.effectiveMm, INK.steel]];
  rows.forEach(([name, v, col], i) => {
    const yy = y + i * row, g = smooth(0.1 + i * 0.15, 0.75 + i * 0.15, f), len = Math.max(2 * k, ((w - lab - tail) * v) / max) * g;
    text(p, name, x, yy + bh, px, css(INK.line, 0.82), { halo: 3 * k, alpha: smooth(0, 0.3, f) });
    c.globalAlpha = smooth(0, 0.3, f);
    c.fillStyle = css(col, 0.95);
    c.fillRect(x + lab, yy, len, bh);
    if (i === 1) {
      c.save();
      clipTo(c, c.getTransform().a, x + lab, yy, len, bh);
      c.beginPath();
      for (let q = -bh; q < len + bh; q += 4 * k) { c.moveTo(x + lab + q, yy + bh); c.lineTo(x + lab + q + bh, yy); }
      c.strokeStyle = css(INK.paper, 0.65);
      c.lineWidth = 1 * k;
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
    text(p, `${num(v * g)} mm`, x + lab + len + 5 * k, yy + bh, px, css(INK.line), { weight: 600, halo: 3 * k, alpha: smooth(0, 0.3, f) });
  });
}

export interface Rect { x: number; y: number; w: number; h: number; }
function panel(p: Pen, r: Rect, alpha: number, solid = 0.72) {
  const { c, k } = p;
  c.globalAlpha = alpha;
  c.fillStyle = css(INK.paper, solid);
  c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = css(INK.line, 0.38);
  c.lineWidth = 0.8 * k;
  c.strokeRect(r.x, r.y, r.w, r.h);
  c.globalAlpha = 1;
}

const state = (b: PartBeat): string => (b.killed ? (b.crew ? 'killed' : 'destroyed') : b.crew ? 'wounded' : 'damaged');
export const strongest = (list: Story[]): Story => list.reduce((a, b) => (RANK[b.report.outcome] >= RANK[a.report.outcome] ? b : a));

function shellLine(s: Story) {
  const r = s.report, d = r.distM < 5 ? '' : r.distM >= 1000 ? `${(r.distM / 1000).toFixed(2)} km` : `${Math.round(r.distM)} m`;
  return [r.shellType, d, r.impactMs > 1 ? `${Math.round(r.impactMs)} m/s` : ''].filter(Boolean).join('  ·  ');
}

export function drawInset(p: Pen, stories: Story[], t: number, folded: number): void {
  const struck = folded + stories.filter((s) => t >= s.strike).length;
  if (struck > 1) text(p, phrase`${struck} hits`, p.w - 14 * p.k, 24 * p.k, 16 * p.k, css(INK.line), { weight: 600, align: 'right', halo: 3.5 * p.k });
}
export function merge(parts: PartBeat[]): PartBeat[] {
  const by = new Map<number, PartBeat>();
  for (const x of parts) { const o = by.get(x.slot); if (!o || x.to >= o.to) by.set(x.slot, x); }
  return [...by.values()].sort((a, b) => Number(b.killed) - Number(a.killed) || a.t - b.t);
}

const sideOf = new WeakMap<PartBeat, -1 | 1>();
export function drawFilm(p: Pen, s: Story, t: number, project: Project, box: Rect, gun: readonly { x: number; y: number }[], fade: number): void {
  const { c, k, w, h } = p, px = 21 * k, gap = 32 * k, mid = box.x + box.w / 2, top = h * 0.17, low = h * 0.74;
  const parts = merge(s.parts).filter((x) => x.killed).slice(0, 6).map((b) => ({ b, at: project(b.at) }));
  for (const { b, at } of parts) if (!sideOf.has(b) || t < b.t) sideOf.set(b, at.x < mid ? -1 : 1);
  c.save();
  for (const side of [-1, 1]) {
    const col = parts.filter((x) => sideOf.get(x.b) === side).sort((a, b) => a.at.y - b.at.y), x = side < 0 ? Math.max(box.x - 26 * k, w * 0.16) : Math.min(box.x + box.w + 26 * k, w * 0.84);
    let y = clamp(col.reduce((a, q) => a + q.at.y, 0) / Math.max(col.length, 1) - ((col.length - 1) * gap) / 2 - 34 * k, top, low - col.length * gap);
    const [g0, g1] = gun, tip = g1 ? (x - g0.x) / (g1.x - g0.x) : -1;
    if (tip > 0 && tip < 1.25) { const bar = g0.y + (g1.y - g0.y) * tip; if (bar > y - 40 * k && bar < y + col.length * gap) y = Math.max(top, bar - col.length * gap - 16 * k); }
    for (const { b, at } of col) {
      const f = smooth(b.t, b.t + 0.18, t) * fade, tone = css(INK.destroyed), ex = x - side * 8 * k, ey = y - 7 * k;
      if (f > 0) {
        c.globalAlpha = f;
        line(p, [[at.x, at.y], [at.x + (ex - at.x) * f, at.y + (ey - at.y) * f]], css(INK.line, 0.8), 1.2 * k);
        c.beginPath();
        c.arc(at.x, at.y, 3.6 * k, 0, 7);
        c.fillStyle = tone;
        c.fill();
        text(p, title(named(b.name)), x, y, px, css(INK.line), { weight: 600, align: side < 0 ? 'right' : 'left', halo: 4 * k, alpha: f });
      }
      y += gap;
    }
  }
  c.restore();
}

/** Draws once out of sight what the film writes on its canvas: the browser builds a program for each kind of drawing, and the picture stands still for that. */
export function rehearseFilm(s: Story, picture: (c: CanvasRenderingContext2D) => void): void {
  const c = new OffscreenCanvas(256, 256).getContext('2d') as unknown as CanvasRenderingContext2D, at = { x: 128, y: 128 };
  const lost: PartBeat = { slot: 0, name: 'Part', crew: false, killed: true, from: 1, to: 0, at: s.focus, t: 0 };
  c.clearRect(0, 0, 256, 256);
  c.imageSmoothingQuality = 'high';
  picture(c);
  for (const fade of [0.5, 1]) drawFilm({ c, w: 256, h: 256, k: 1 }, { ...s, parts: [lost] }, 1, () => at, { x: 110, y: 100, w: 60, h: 60 }, [], fade);
}

export function rehearseInset(s: Story, picture: (c: CanvasRenderingContext2D) => void): void {
  const cv = new OffscreenCanvas(420, 260), c = cv.getContext('2d') as unknown as CanvasRenderingContext2D;
  for (const folded of [0, 1]) {
    c.clearRect(0, 0, 420, 260);
    picture(c);
    drawInset({ c, w: 420, h: 260, k: 1 }, [s], s.verdict, folded);
  }
  cv.transferToImageBitmap().close();
}

export interface Callout { part: PartBeat; no: number; left: boolean; y: number; }
export function placeCallouts(parts: PartBeat[], project: Project, w: number, h: number, k: number): Callout[] {
  const list = merge(parts).slice(0, 10).sort((a, b) => a.t - b.t).map((part, i) => ({ part, no: i + 1, at: project(part.at), left: false, y: 0 }));
  const byX = [...list].sort((a, b) => a.at.x - b.at.x);
  byX.forEach((c, i) => { c.left = i < Math.floor(byX.length / 2) || (byX.length === 1 && c.at.x < w * 0.42); });
  for (const left of [true, false]) {
    const col = list.filter((c) => c.left === left).sort((a, b) => a.at.y - b.at.y), gap = 36 * k, top = 150 * k, bottom = h - 250 * k;
    let y = clamp(h * 0.42 - (col.length * gap) / 2, top, Math.max(top, bottom));
    for (const c of col) { c.y = y; y += gap; }
  }
  return list;
}

function columns(p: Pen, calls: Callout[], m: number) {
  const { c, k, w } = p;
  c.font = `600 ${15 * k}px ${STACK}`;
  const wide = (left: boolean) => Math.max(...calls.filter((q) => q.left === left).map((q) => c.measureText(named(q.part.name)).width), 100 * k) + 40 * k;
  return { left: m + wide(true), right: w - m - wide(false) };
}
export function drawBig(p: Pen, stories: Story[], t: number, project: Project, calls: Callout[], reveal: number): void {
  const s = strongest(stories), r = s.report, { c, w, h, k } = p, ink = css(INK.line), m = 22 * k;
  c.save();
  const frame = smooth(0, 0.5, reveal);
  c.globalAlpha = 0.5 * frame;
  c.strokeStyle = ink;
  c.lineWidth = 1 * k;
  c.strokeRect(m, m, w - 2 * m, h - 2 * m);
  c.lineWidth = 0.6 * k;
  c.strokeRect(m - 7 * k, m - 7 * k, w - 2 * m + 14 * k, h - 2 * m + 14 * k);
  for (let i = 1; i < 6; i++) for (const y of [m, h - m]) line(p, [[(w * i) / 6, y - 7 * k], [(w * i) / 6, y]], ink, 0.8 * k);
  for (let i = 1; i < 4; i++) for (const x of [m, w - m]) line(p, [[x - (x === m ? 7 * k : 0), (h * i) / 4], [x + (x === m ? 0 : 7 * k), (h * i) / 4]], ink, 0.8 * k);
  c.globalAlpha = 1;

  const x0 = m + 20 * k, v = judge(s), shown = smooth(s.verdict, s.verdict + 0.5, t) * frame, before = (1 - smooth(s.verdict - 0.2, s.verdict + 0.1, t)) * frame;
  if (before > 0) {
    text(p, named(r.shell), x0, m + 46 * k, 30 * k, ink, { weight: 600, alpha: before });
    text(p, shellLine(s), x0, m + 70 * k, 15 * k, css(INK.line, 0.8), { alpha: before });
  }
  if (shown > 0) {
    text(p, v.title, x0, m + 46 * k, 34 * k, css(VERDICT_TONE[v.tone]), { weight: 600, alpha: shown, halo: 6 * k });
    text(p, v.reason, x0, m + 71 * k, 15 * k, css(INK.line, 0.92), { alpha: shown, halo: 5 * k });
  }

  const key = s.key;
  if (key) {
    const f = clamp((t - key.t) / 1.6, 0, 1), bw = 312 * k, bh = 236 * k, y = h - m - bh;
    if (f > 0) panel(p, { x: m, y, w: bw, h: bh }, smooth(0, 0.15, f) * frame, 0.88);
    text(p, phrase`Section: ${title(named(key.hit.name))}`, m + 12 * k, y + 19 * k, 13 * k, css(INK.line, 0.85), { alpha: smooth(0, 0.2, f) * frame });
    drawSection(p, m + 1, y + 28 * k, bw - 2, 150 * k, key.hit, f * frame, true);
    drawBalance(p, m + 12 * k, y + 188 * k, bw - 20 * k, key.hit, f * frame, true);
    if (t >= key.t) angleMark(p, s, t, project);
  }
  if (t < s.verdict + 0.3) { c.globalAlpha = 1 - smooth(s.verdict, s.verdict + 0.3, t); }
  c.globalAlpha = 1;

  const col2 = columns(p, calls, m);
  for (const q of calls) {
    const f = smooth(q.part.t, q.part.t + 0.4, t) * frame;
    if (f <= 0) continue;
    const a = project(q.part.at), col = css(q.part.killed ? INK.destroyed : INK.damaged), R = 11 * k;
    const bx = q.left ? col2.left : col2.right, bend = bx + (q.left ? 26 : -26) * k;
    const lx = bx + (q.left ? R : -R), mx = lx + (bend - lx) * Math.min(1, f * 2), end = Math.max(0, f * 2 - 1);
    line(p, [[lx, q.y], [mx, q.y], [mx + (a.x - mx) * end, q.y + (a.y - q.y) * end]], css(INK.line, 0.8), 1 * k);
    if (end > 0.95) { c.beginPath(); c.arc(a.x, a.y, 3 * k, 0, 7); c.fillStyle = col; c.fill(); }
    c.globalAlpha = f;
    c.beginPath();
    c.arc(bx, q.y, R, 0, 7);
    c.fillStyle = css(INK.paper, 0.9);
    c.fill();
    c.strokeStyle = col;
    c.lineWidth = 1.6 * k;
    c.stroke();
    c.globalAlpha = 1;
    text(p, String(q.no), bx, q.y + 4.6 * k, 13 * k, ink, { align: 'center', weight: 600, alpha: f });
    const tx = bx + (q.left ? -R - 8 * k : R + 8 * k), al: CanvasTextAlign = q.left ? 'right' : 'left';
    text(p, named(q.part.name), tx, q.y - 1 * k, 15 * k, ink, { align: al, weight: 600, alpha: f, halo: 3 * k });
    text(p, title(told(state(q.part))), tx, q.y + 14 * k, 12.5 * k, col, { align: al, alpha: f, halo: 3 * k });
  }
  titleBlock(p, s, frame, m);
  c.restore();
}

function angleMark(p: Pen, s: Story, t: number, project: Project) {
  const b = s.key!, { c, k } = p, f = smooth(b.t, b.t + 0.6, t) * (1 - smooth(s.verdict + 0.4, s.verdict + 1, t));
  if (f <= 0) return;
  const o = project(b.point), len = 1.15, back = s.dir.clone().negate(), tip = project(b.point.clone().addScaledVector(b.normal, len * f)), ink = css(INK.line);
  c.globalAlpha = f;
  line(p, [[o.x, o.y], [tip.x, tip.y]], ink, 1.1 * k, [9 * k, 3 * k, 2 * k, 3 * k]);
  const ang = b.normal.angleTo(back);
  if (ang > 0.06) {
    const pts: [number, number][] = [], v = new THREE.Vector3();
    for (let i = 0; i <= 16; i++) {
      const q = (i / 16) * f;
      v.copy(b.normal).multiplyScalar(Math.sin((1 - q) * ang) / Math.sin(ang)).addScaledVector(back, Math.sin(q * ang) / Math.sin(ang));
      const u = project(v.multiplyScalar(len * 0.72).add(b.point));
      pts.push([u.x, u.y]);
    }
    line(p, pts, ink, 1.1 * k);
    const mid = project(b.normal.clone().add(back).normalize().multiplyScalar(len * 0.9).add(b.point));
    text(p, `${Math.round(b.hit.angleDeg)}°`, mid.x, mid.y + 5 * k, 16 * k, ink, { align: 'center', weight: 600, halo: 4 * k, alpha: f });
  }
  c.globalAlpha = 1;
}

function titleBlock(p: Pen, s: Story, f: number, m: number) {
  const { c, w, h, k } = p, r = s.report, name = (id: typeof r.victimDef) => { try { return getDef(id).name; } catch { return id; } };
  const rows: [string, string][] = [
    [phrase`Target`, name(r.victimDef)], [phrase`Fired by`, r.shooterName ? `${r.shooterName}, ${name(r.shooterDef)}` : name(r.shooterDef)], [phrase`Round`, named(r.shell)], [phrase`Range`, shellLine(s).split('  ·  ').slice(1).join(', ')],
  ];
  const bw = 300 * k, rh = 24 * k, x = w - m - bw, y = h - m - rows.length * rh;
  c.globalAlpha = f;
  c.fillStyle = css(INK.paper, 0.85);
  c.fillRect(x, y, bw, rows.length * rh);
  rows.forEach(([a, b], i) => {
    const yy = y + i * rh;
    line(p, [[x, yy], [w - m, yy]], css(INK.line, 0.45), 0.8 * k);
    text(p, a, x + 10 * k, yy + 16.5 * k, 12 * k, css(INK.line, 0.65), { alpha: f });
    let px = 13.5 * k;
    c.font = `600 ${px}px ${STACK}`;
    px = Math.min(px, (px * (bw - 88 * k)) / Math.max(1, c.measureText(b).width));
    text(p, b, x + 78 * k, yy + 16.5 * k, px, css(INK.line), { weight: 600, alpha: f });
  });
  c.globalAlpha = f;
  line(p, [[x, y], [x, h - m]], css(INK.line, 0.45), 0.8 * k);
  line(p, [[x + 68 * k, y], [x + 68 * k, h - m]], css(INK.line, 0.3), 0.8 * k);
  c.globalAlpha = 1;
}
