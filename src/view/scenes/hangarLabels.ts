import * as THREE from 'three';
import { clamp, DEG, smooth } from '../../core/math.ts';
import type { ArmourMap, FaceHit } from '../xray/heat.ts';
import { css, INK } from '../xray/palette.ts';
import type { Measure } from './hangarLegend.ts';
import type { PartHit } from './partPick.ts';
import { named } from '../../words/index.ts';

const STACK = '"Bahnschrift","DIN Alternate","DIN 2014","Roboto Condensed","Arial Narrow",sans-serif';

export class HangarLabels {
  private readonly c: CanvasRenderingContext2D;
  private readonly camera: THREE.PerspectiveCamera;
  private w = 2;
  private h = 2;

  constructor(c: CanvasRenderingContext2D, camera: THREE.PerspectiveCamera) {
    this.c = c;
    this.camera = camera;
  }

  private project(v: THREE.Vector3) {
    const p = v.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h };
  }
  draw(w: number, h: number, size: readonly [w: number, h: number], reveal: number, hot: FaceHit | null, plates: ArmourMap | null, measure: Measure, part: PartHit | null) {
    this.w = w;
    this.h = h;
    const { c } = this, px = w / size[0], k = px * clamp(size[1] / 860, 0.85, 1.35), ink = smooth(0.55, 1, reveal);
    c.globalAlpha = ink;
    c.lineJoin = 'round';
    if (hot) {
      const pts = hot.face.verts.map((v) => this.project(v));
      c.beginPath();
      pts.forEach((p, i) => { if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); });
      c.closePath();
      c.strokeStyle = 'rgba(10,14,18,.75)'; c.lineWidth = 4.5 * px; c.stroke();
      c.strokeStyle = css(INK.line); c.lineWidth = 1.8 * px; c.stroke();
    }
    if (plates) this.numbers(plates, measure, k);
    if (part) this.tag(part, k);
    c.globalAlpha = 1;
  }
  private numbers(plates: ArmourMap, measure: Measure, k: number): void {
    const { c } = this, eye = this.camera.position, d = new THREE.Vector3(), taken: { x: number; y: number; w: number }[] = [], named: { key: string; x: number; y: number }[] = [];
    const list = plates.faces.map((f) => { d.copy(f.centre).sub(eye); const t = d.length(); return { f, size: (f.area * -f.n.dot(d)) / (t * t * t) }; }).filter((q) => q.size > 0).sort((a, b) => b.size - a.size).slice(0, 46);
    const min = ((22 * k) / this.h) ** 2 * Math.tan((this.camera.fov * DEG) / 2) ** 2 * 4;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const { f, size } of list) {
      if (size < min) break;
      d.copy(f.centre).sub(eye);
      const far = d.length();
      d.divideScalar(far);
      const seen = plates.cast(eye, d);
      if (!seen || seen.t < far - 0.05) continue;
      const cos = -f.n.dot(d), mm = measure === 'nominal' ? f.plate.thicknessMm : (f.plate.thicknessMm * (f.plate.ke ?? 1)) / Math.max(0.13, cos), text = `${mm < 9.5 ? Math.round(mm * 10) / 10 : Math.round(mm)}`, p = this.project(f.centre), key = `${f.plate.name}|${text}`;
      const px = Math.round(clamp(Math.sqrt(size / min) * 9, 11, 17) * k);
      c.font = `600 ${px}px ${STACK}`;
      const w = c.measureText(text).width + 8 * k;
      if (taken.some((q) => Math.abs(q.x - p.x) < (q.w + w) / 2 && Math.abs(q.y - p.y) < px * 1.25) || named.some((q) => q.key === key && Math.hypot(q.x - p.x, q.y - p.y) < 110 * k)) continue;
      taken.push({ x: p.x, y: p.y, w });
      named.push({ key, x: p.x, y: p.y });
      c.fillStyle = mm < 70 ? 'rgba(24,20,18,.92)' : 'rgba(250,244,230,.96)';
      c.fillText(text, p.x, p.y);
    }
  }
  private tag(part: PartHit, k: number) {
    const { c } = this, name = named(part.name), p = this.project(part.point), px = 15 * k, left = p.x > this.w * 0.68, dir = left ? -1 : 1, x = p.x + dir * 58 * k, y = p.y - 52 * k;
    c.strokeStyle = css(INK.line);
    c.lineWidth = 1.3 * k;
    c.beginPath(); c.arc(p.x, p.y, 3 * k, 0, 7); c.moveTo(p.x + dir * 3 * k, p.y - 3 * k); c.lineTo(x, y); c.lineTo(x + dir * 14 * k, y); c.stroke();
    c.font = `600 ${px}px ${STACK}`;
    const w = c.measureText(name).width + 20 * k, bx = left ? x - 14 * k - w : x + 14 * k;
    c.fillStyle = css(INK.line);
    c.fillRect(bx, y - px * 0.85, w, px * 1.7);
    c.fillStyle = css(INK.paper);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(name, bx + 10 * k, y + 0.5 * k);
  }
}
