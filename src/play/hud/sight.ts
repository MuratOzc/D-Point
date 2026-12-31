import { clamp, damp } from '../../core/math.ts';
import { IMAGERS } from '../../content/imagers.ts';
import { keyLabel } from '../input/keys.ts';
import { touching } from '../input/touching.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import type { HudFrame } from './frame.ts';
import { activeWeapon, hasLadder, milStep, rangeMarks, type Active, type RangeMark } from './reticle.ts';
import { named, phrase } from '../../words/index.ts';

const CHOKE_M = 2.5;
const CHOKE_AT = [400, 600, 800, 1000, 1500];
const marks: RangeMark[] = [];
let key = '';

function ladder(a: Active, f: HudFrame, yMin: number, yMax: number, tickGap: number, labelGap: number): RangeMark[] {
  const k = `${a.shell.id}|${f.zeroM}|${f.pxPerMrad.toFixed(3)}|${yMin.toFixed(0)}|${yMax.toFixed(0)}|${tickGap}`;
  if (k !== key) { key = k; rangeMarks(marks, a.shell, f.zeroM, f.pxPerMrad, yMin, yMax, tickGap, labelGap); }
  return marks;
}
export const fieldRadius = (w: number, h: number): number => Math.min(h * 0.62, w * 0.47);

/** Black from the edge of the round field to beyond the corners. */
export function roundMask(p: Pen, x: number, y: number, r: number): void {
  const wide = Math.hypot(p.w, p.h);
  p.path.start();
  p.path.bow(x, y, r + wide / 2, 0, 7);
  p.path.stroke('#050706', wide);
}
export function squareMask(p: Pen, x: number, y: number, w: number, h: number, r: number): void {
  const x0 = p.snap(x), y0 = p.snap(y), x1 = p.snap(x + w), y1 = p.snap(y + h), black = '#050706';
  p.rect(0, 0, p.w, y0, black);
  p.rect(0, y1, p.w, p.h - y1, black);
  p.rect(0, y0, x0, y1 - y0, black);
  p.rect(x1, y0, p.w - x1, y1 - y0, black);
  for (const right of [false, true]) for (const low of [false, true]) {
    p.c.save();
    p.clip(right ? x1 - r : x0, low ? y1 - r : y0, r, r);
    p.path.start();
    p.path.bow(right ? x1 - r : x0 + r, low ? y1 - r : y0 + r, r * 1.5, 0, 7);
    p.path.stroke(black, r);
    p.restore();
  }
}
function slew(p: Pen, f: HudFrame, cx: number, cy: number, color: string) {
  const dx = f.aim.x - cx, dy = f.aim.y - cy, d = Math.hypot(dx, dy), k = p.k;
  if (d < 5 * k) return;
  const r = 9 * k, edge = Math.min((fieldRadius(p.w, p.h) - 30 * k) / d, (p.h / 2 - 76 * k) / Math.max(1, Math.abs(dy)));
  if (edge < 1) {
    const ux = dx / d, uy = dy / d, x = cx + dx * edge, y = cy + dy * edge;
    p.path.start();
    p.path.move(x - ux * 13 * k - uy * 12 * k, y - uy * 13 * k + ux * 12 * k); p.path.to(x, y); p.path.to(x - ux * 13 * k + uy * 12 * k, y - uy * 13 * k - ux * 12 * k);
    p.ink(color, 2.6, 2.2);
    return;
  }
  if (d > r + 16 * k) p.line(cx + (dx / d) * 14 * k, cy + (dy / d) * 14 * k, f.aim.x - (dx / d) * r, f.aim.y - (dy / d) * r, color, 1, 1.5);
  p.arc(f.aim.x, f.aim.y, r, 0, 7, color, 1.5);
}
function reloadArc(p: Pen, a: Active, x: number, y: number, r: number, color: string) {
  if (a.s.reload <= 0 || a.s.reloadTotal < 0.8) return;
  const t = clamp(1 - a.s.reload / a.s.reloadTotal, 0, 1);
  p.arc(x, y, r, Math.PI, Math.PI * 2, 'rgba(240,234,219,.25)', 2, 0);
  p.arc(x, y, r, Math.PI, Math.PI * (1 + t), color, 2.6, 2);
}
const metres = (m: number) => `${Math.round(m)} m`;

export class Ww2Sight {
  private drum = 0;
  draw(p: Pen, f: HudFrame) {
    const { k, w, h } = p, cx = w / 2, cy = h / 2, R = fieldRadius(w, h), a = f.vehicle && f.def ? activeWeapon(f.vehicle, f.def) : null;
    roundMask(p, cx, cy, R);
    p.path.start();
    p.path.bow(cx, cy, R, 0, 7);
    p.path.stroke('rgba(5,7,6,.55)', 14 * k);
    if (!a) return;
    const col = p.mark;

    const step = milStep(f.pxPerMrad, 15 * k), gap = 26 * k, px = step * f.pxPerMrad, reach = R * 0.5;
    p.path.start();
    let last = 0;
    for (let i = 1; i * px < reach; i++) {
      const x = i * px;
      if (x < gap) continue;
      last = x;
      const len = (i % 4 === 0 ? 11 : i % 2 === 0 ? 7 : 4) * k;
      for (const s of [-1, 1]) { p.path.move(cx + s * x, cy); p.path.to(cx + s * x, cy + len); }
    }
    for (const s of [-1, 1]) { p.path.move(cx + s * gap, cy); p.path.to(cx + s * last, cy); }
    p.ink(col, 1.25, 1.8);
    for (let i = 4; i * px < reach; i += 4) if (i * px > gap) for (const s of [-1, 1]) p.text(String(i * step), cx + s * i * px, cy + 24 * k, 12, col, 0, 'text', 2.4);

    p.path.start();
    p.path.move(cx - 9 * k, cy + 15 * k);
    p.path.to(cx, cy);
    p.path.to(cx + 9 * k, cy + 15 * k);
    p.ink(col, 1.75, 2);

    if (hasLadder(a.shell)) {
      const yMax = Math.min(R * 0.62, h * 0.33), list = ladder(a, f, -R * 0.42, yMax, 5 * k, 15 * k);
      const top = f.zeroM > 0 ? -1 : 1;
      let end = 0, begin = 0;
      p.path.start();
      for (const t of list) {
        end = Math.max(end, t.y);
        begin = Math.min(begin, t.y);
        if (Math.abs(t.y) < 17 * k && t.y > -3 * k) continue;
        const l = (t.major === 2 ? 15 : t.major === 1 ? 10 : 5) * k;
        p.path.move(cx - l, cy + t.y);
        p.path.to(cx + l, cy + t.y);
      }
      if (end > 20 * k) { p.path.move(cx, cy + 20 * k); p.path.to(cx, cy + end); }
      if (top < 0 && begin < -10 * k) { p.path.move(cx, cy - 10 * k); p.path.to(cx, cy + begin); }
      p.ink(col, 1.25, 1.8);
      for (const t of list) if (t.label && (t.y > 24 * k || t.y < -9 * k)) p.text(String(t.m), cx - 21 * k, cy + t.y + 4 * k, 12, col, 1, 'text', 2.4);
    }
    if (!touching.on) this.choke(p, f, cx + R * 0.36, cy + R * 0.44);
    slew(p, f, cx, cy, col);
    reloadArc(p, a, cx, cy, 34 * k, col);
    if (!touching.on) this.setting(p, f, a, Math.min(cx + R + 34 * k, w - 190 * k), cy);
  }
  private choke(p: Pen, f: HudFrame, x: number, y: number) {
    const { k } = p, dx = 30 * k, col = p.mark;
    p.path.start();
    p.path.move(x - 6 * k, y);
    p.path.to(x + dx * CHOKE_AT.length - 8 * k, y);
    CHOKE_AT.forEach((m, i) => {
      const hgt = (CHOKE_M / m) * 1000 * f.pxPerMrad;
      p.path.move(x + i * dx, y - hgt);
      p.path.to(x + i * dx + 17 * k, y - hgt);
    });
    p.ink(col, 1.25, 1.8);
    CHOKE_AT.forEach((m, i) => p.text(String(m / 100), x + i * dx + 8.5 * k, y + 15 * k, 12, col, 0, 'text', 2.4));
    p.text(phrase`Tank height, range × 100 m`, x - 6 * k, y + 31 * k, 12, col, -1, 'text', 2.4);
  }
  private setting(p: Pen, f: HudFrame, a: Active, x: number, cy: number) {
    const { c, k } = p, wd = 104 * k, hd = 132 * k, y = cy - hd / 2, gap = 34 * k;
    this.drum = Math.abs(this.drum - f.zeroM) > 600 ? f.zeroM : damp(this.drum, f.zeroM, 16, f.dt);
    p.text(phrase`Sight set to`, x, y - 14 * k, 14, C.dim, -1, 'text', 0);
    c.save();
    p.clip(x, y, wd, hd);
    p.rect(x, y, wd, hd, '#121713');
    const at = this.drum / 100;
    for (let i = Math.max(0, Math.floor(at) - 3); i <= Math.min(40, at + 3); i++) {
      const o = (at - i) * gap, yy = cy + o, near = Math.abs(o) < gap * 0.5;
      p.rect(x, yy - 0.75 * k, 14 * k, 1.5 * k, C.dim);
      if (i < 40) p.rect(x, yy - gap / 2 - 0.5 * k, 7 * k, k, C.faint);
      p.text(i === 0 ? '0' : String(i * 100), x + wd - 14 * k, yy + 7 * k, near ? 24 : 19, near ? C.paper : C.faint, 1, 'head', 0);
    }
    p.restore();
    c.strokeStyle = C.faint;
    c.lineWidth = k;
    c.strokeRect(x, y, wd, hd);
    p.path.start();
    p.path.move(x - 9 * k, cy - 6 * k);
    p.path.to(x + k, cy);
    p.path.to(x - 9 * k, cy + 6 * k);
    p.path.fill(C.signal);
    const tx = x, ty = y + hd;
    p.text(phrase`Scale for ${named(a.shell.name)}`, tx, ty + 24 * k, 14, C.dim, -1, 'text', 0);
    if (f.vehicle!.rangeM !== null) p.text(phrase`Estimated ${metres(Math.round(f.vehicle!.rangeM / 50) * 50)}`, tx, ty + 46 * k, 16, C.paper, -1, 'text', 0);
    p.text(phrase`Magnification ${f.zoom}×`, tx, ty + (f.vehicle!.rangeM !== null ? 68 : 46) * k, 16, C.paper, -1, 'text', 0);
  }
}

export class ModernSight {
  draw(p: Pen, f: HudFrame) {
    const { k, w, h } = p, cx = w / 2, cy = h / 2, v = f.vehicle, a = v && f.def ? activeWeapon(v, f.def) : null;
    const dispW = Math.min(w, h * (16 / 9));
    if (w - dispW > 2) squareMask(p, cx - dispW / 2, 0, dispW, h, 24 * k);
    if (!v || !a) return;
    const col = p.mark, hw = Math.min(w * 0.5 - 24 * k, h * 0.62), hh = h * 0.36, q = 26 * k;
    p.path.start();
    if (!touching.on) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = cx + sx * hw, y = cy + sy * hh;
      p.path.move(x, y - sy * q);
      p.path.to(x, y);
      p.path.to(x - sx * q, y);
    }
    p.ink(col, 1.5, 1.5);

    const step = milStep(f.pxPerMrad, 16 * k), px = step * f.pxPerMrad, gap = 15 * k, arm = Math.min(h * 0.28, w * 0.2);
    p.path.start();
    for (const s of [-1, 1]) {
      p.path.move(cx + s * gap, cy);
      p.path.to(cx + s * arm, cy);
      for (let i = 1; i * px <= arm; i++) if (i * px > gap) { const l = (i % 5 === 0 ? 8 : 4) * k; p.path.move(cx + s * i * px, cy - l); p.path.to(cx + s * i * px, cy + l); }
    }
    p.path.move(cx, cy - gap);
    p.path.to(cx, cy - arm * 0.45);
    p.ink(col, 1.25, 1.8);
    for (let i = 5; i * px <= arm; i += 5) for (const s of [-1, 1]) p.text(String(i * step), cx + s * i * px, cy - 13 * k, 12, col, 0, 'dial', 2.4);
    p.rect(cx - 2 * k, cy - 2 * k, 4 * k, 4 * k, C.halo);
    p.rect(cx - 1.1 * k, cy - 1.1 * k, 2.2 * k, 2.2 * k, col);

    if (hasLadder(a.shell)) {
      const list = ladder(a, f, -arm * 0.42, hh * 0.86, 5 * k, 16 * k);
      let end = gap + 8 * k;
      p.path.start();
      for (const t of list) {
        end = Math.max(end, t.y);
        if (Math.abs(t.y) < gap * 0.6) continue;
        const l = (t.major === 2 ? 16 : t.major === 1 ? 10 : 5) * k;
        p.path.move(cx, cy + t.y);
        p.path.to(cx + l, cy + t.y);
      }
      p.path.move(cx, cy + gap);
      p.path.to(cx, cy + end);
      p.ink(col, 1.25, 1.8);
      for (const t of list) if (t.label && (t.y > 20 * k || t.y < -10 * k)) p.text(String(t.m), cx + 22 * k, cy + t.y + 4 * k, 12, col, -1, 'dial', 2.4);
    } else {
      p.path.start();
      p.path.move(cx, cy + gap);
      p.path.to(cx, cy + arm * 0.45);
      p.ink(col, 1.25, 1.8);
      const life = a.shell.guidance?.rangeM;
      p.text(a.shell.guidance?.kind === 'laser' ? phrase`Keep the laser on the target` : phrase`Keep the cross on the target`, cx, cy + arm * 0.45 + 20 * k, 13, col, 0, 'dial', 2.4);
      if (life) p.text(phrase`Reach ${metres(life)}`, cx, cy + arm * 0.45 + 38 * k, 13, col, 0, 'dial', 2.4);
    }
    if (f.lead) {
      p.arc(f.lead.x, f.lead.y, 13 * k, 0, 7, C.signal, 2);
      p.rect(f.lead.x - 1.5 * k, f.lead.y - 1.5 * k, 3 * k, 3 * k, C.signal);
    }
    slew(p, f, cx, cy, col);
    reloadArc(p, a, cx, cy, 34 * k, col);
    this.readouts(p, f, cx, cy, hw, hh, arm);
  }
  private readouts(p: Pen, f: HudFrame, cx: number, cy: number, hw: number, hh: number, arm: number) {
    if (touching.on) return;
    const { k } = p, v = f.vehicle!, near = arm + 26 * k, top = cy - hh + 34 * k;
    this.cell(p, phrase`Sight set to`, metres(f.zeroM), cx - near, cy + 14 * k, 1);
    this.cell(p, f.def?.kind === 'ground' && f.def.optics.lrf ? phrase`Laser` : phrase`Distance`, v.rangeM === null ? phrase`${keyLabel('range')} to measure` : metres(v.rangeM), cx + near, cy + 14 * k, -1, v.rangeM !== null);
    this.cell(p, phrase`Magnification`, `${f.zoom.toFixed(1)}×`, cx - hw + 40 * k, top, -1);
    this.cell(p, phrase`Channel`, f.thermal && f.def?.kind === 'ground' && f.def.optics.thermal ? phrase`Thermal, ${IMAGERS[f.def.optics.thermal].cols} × ${IMAGERS[f.def.optics.thermal].rows}` : phrase`Day`, cx + hw - 40 * k, top, 1);
  }
  private cell(p: Pen, name: string, value: string, x: number, y: number, align: number, strong = true) {
    p.text(name, x, y - 21 * p.k, 12, C.dim, align, 'dial', 2.2);
    p.text(value, x, y, 19, strong ? C.paper : C.dim, align, 'dial', 2.6);
    const k = p.k, bw = Math.max(p.width(name, 12, 'dial'), p.width(value, 19, 'dial')) + 16 * k;
    p.back(align < 0 ? x - 8 * k : x - bw + 8 * k, y - 36 * k, bw, 44 * k);
  }
}

export function drawBinocular(p: Pen, f: HudFrame): void {
  const { c, k, w, h } = p, cx = w / 2, cy = h / 2, R = h * 0.5, off = h * 0.27;
  const mid = p.snap(cx);
  for (const [x, wide, at] of [[0, mid, cx - off], [mid, w - mid, cx + off]]) {
    c.save();
    p.clip(x, 0, wide, h);
    roundMask(p, at, cy, R);
    p.restore();
  }
  const step = milStep(f.pxPerMrad, 18 * k), px = step * f.pxPerMrad;
  p.path.start();
  for (let i = -8; i <= 8; i++) { const l = (i % 4 === 0 ? 12 : 6) * k; if (i) { p.path.move(cx + i * px, cy - l); p.path.to(cx + i * px, cy + l); } }
  for (let i = 1; i <= 4; i++) { p.path.move(cx - 5 * k, cy - i * px); p.path.to(cx + 5 * k, cy - i * px); }
  p.ink(p.mark, 1.25, 1.8);
  for (let i = 4; i <= 8; i += 4) for (const s of [-1, 1]) p.text(String(i * step), cx + s * i * px, cy + 27 * k, 12, p.mark, 0);
  const { x, y } = f.bore, r = 11 * k;
  if (!f.bore.visible || Math.min(Math.hypot(x - cx - off, y - cy), Math.hypot(x - cx + off, y - cy)) > R - 2 * r) return;
  p.arc(x, y, r, 0, 7, p.mark, 1.5, 2);
}
