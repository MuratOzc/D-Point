import { Vector3 } from 'three';
import { clamp, compass } from '../../core/math.ts';
import type { GameSession } from '../../battle/session.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { getDef } from '../../content/index.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import type { Pen } from './pen.ts';

export type Weight = 0 | 1 | 2;
export interface Threat { shooterId: number; weight: Weight; bearing: number; bornAt: number; at: number; }
export const LIFE_S = [1.4, 2.6, 5.5] as const, MOST = 3;
const SAME_DEG = 14, from = new Vector3();
const apart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export function weightOf(r: HitReport): Weight {
  if (r.shellType === 'MG') return 0;
  const mm = getDef(r.shooterDef).weapons.flatMap((w) => w.ammo).find((a) => a.shell.name === r.shell)?.shell.caliberMm ?? 100;
  return mm < 15 ? 0 : mm < 60 ? 1 : 2;
}
export class Threats {
  readonly list: Threat[] = [];
  onEvent(e: SimEvent, s: GameSession, now: number) {
    if (e.t === 'phase') this.clear();
    if (e.t !== 'hit') return;
    const r = e.report, me = s.world.players.get(s.localPlayerId)?.vehicleId, v = s.world.vehicles.get(r.victimId);
    if (r.victimId !== me || r.shooterId === r.victimId || !v) return;
    this.add(r.shooterId, weightOf(r), compass(from.set(...r.dir).applyQuaternion(v.quat).negate()), now);
  }
  add(shooterId: number, weight: Weight, bearing: number, now: number) {
    this.tick(now);
    const near = this.list.filter((t) => t.shooterId === shooterId || apart(t.bearing, bearing) < SAME_DEG), heavier = near.find((t) => t.weight > weight), same = near.find((t) => t.weight === weight);
    if (heavier) return;
    for (const t of near) if (t.weight < weight) this.list.splice(this.list.indexOf(t), 1);
    if (same) { Object.assign(same, { shooterId, bearing, at: now }, weight === 2 && { bornAt: now }); return; }
    this.list.push({ shooterId, weight, bearing, bornAt: now, at: now });
    this.list.sort((a, b) => b.weight - a.weight || b.at - a.at);
    this.list.length = Math.min(this.list.length, MOST);
  }
  tick(now: number) { for (let i = this.list.length - 1; i >= 0; i--) { const t = this.list[i]; if (now - t.at > LIFE_S[t.weight]) this.list.splice(i, 1); } }
  under(now: number) { return this.list.some((t) => t.weight > 0 && now - t.at < 4); }
  clear() { this.list.length = 0; }
}

const HALF = [0.055, 0.1, 0.18] as const, SPIKE = [0, 8, 19] as const, BODY = [3.2, 3, 4] as const, ALPHA = [0.62, 0.85, 1] as const;
export interface Dial { x: number; y: number; r: number; turn: number; scale: number; spread: number; }
export function lookDial(p: Pen, f: HudFrame): Dial {
  const e = f.camera.matrixWorld.elements;
  return { x: p.w / 2, y: p.h / 2, r: Math.min(p.w, p.h) * 0.3, turn: f.view === 'bombsight' ? Math.atan2(e[4], -e[6]) : Math.atan2(-e[8], e[10]), scale: 1, spread: 1 };
}
export function drawThreats(p: Pen, list: readonly Threat[], now: number, d: Dial): void {
  const { c } = p, k = p.k * d.scale;
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i], a = (t.bearing * Math.PI) / 180 - d.turn - Math.PI / 2, age = now - t.at, fresh = clamp(1 - (now - t.bornAt) * 4, 0, 1), wide = HALF[t.weight] * d.spread * (1 + 0.35 * fresh), body = BODY[t.weight] * k, spike = SPIKE[t.weight] * k;
    c.globalAlpha = ALPHA[t.weight] * clamp((LIFE_S[t.weight] - age) / (LIFE_S[t.weight] * 0.4), 0, 1);
    c.beginPath();
    c.arc(d.x, d.y, d.r, a - wide, a + wide);
    for (let n = 8; n >= -8; n--) { const q = n / 8, o = d.r + body + spike * (1 - Math.abs(q)) ** 2.2; c.lineTo(d.x + Math.cos(a + q * wide) * o, d.y + Math.sin(a + q * wide) * o); }
    c.closePath();
    c.strokeStyle = C.halo;
    c.lineWidth = (t.weight ? 3 : 2) * k;
    c.stroke();
    c.fillStyle = C.red;
    c.fill();
    if (fresh > 0 && t.weight === 2) { c.globalAlpha *= fresh * 0.7; c.fillStyle = '#ffffff'; c.fill(); }
    c.globalAlpha = 1;
  }
}
