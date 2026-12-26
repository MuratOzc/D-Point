import { Quaternion, Vector3 } from 'three';
import { clamp, smooth } from '../core/math.ts';
import type { BattleMap } from '../world/types.ts';
import type { V3 } from '../core/types/ids.ts';

export interface Point { x: number; y: number; z: number; }
export const SOUND_MS = 340;
export const point = (p: V3): Point => ({ x: p[0], y: p[1], z: p[2] });
export const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const inv = new Quaternion(), dir = new Vector3(), from = new Vector3(), out = new Vector3();
const NONE: ReadonlySet<number> = new Set(), CREST_M = 14, OWN_WALLS_M = 12, NEAR_WALLS_M = 400, HOUSE_M = 1.3;

export class Ear {
  readonly pos = new Vector3();
  readonly vel = new Vector3();
  map: BattleMap | null = null;
  destroyed: ReadonlySet<number> = NONE;
  private readonly quat = new Quaternion();
  private readonly right = new Vector3(1, 0, 0);
  private fresh = true;

  place(pos: Vector3, quat: Quaternion, dt: number) {
    const moved = pos.distanceTo(this.pos);
    if (this.fresh || dt <= 0 || moved > 60 + 500 * dt) this.vel.set(0, 0, 0);
    else {
      const k = 1 - Math.exp(-10 * dt);
      this.vel.x += ((pos.x - this.pos.x) / dt - this.vel.x) * k;
      this.vel.y += ((pos.y - this.pos.y) / dt - this.vel.y) * k;
      this.vel.z += ((pos.z - this.pos.z) / dt - this.vel.z) * k;
    }
    this.fresh = false;
    this.pos.copy(pos);
    this.quat.copy(quat);
    this.right.set(1, 0, 0).applyQuaternion(quat);
  }
  reset() { this.fresh = true; }
  dist(p: Point) { return apart(this.pos, p); }
  pan(p: Point) {
    const x = p.x - this.pos.x, y = p.y - this.pos.y, z = p.z - this.pos.z, d = Math.hypot(x, y, z);
    return d < 1e-3 ? 0 : clamp(((x * this.right.x + y * this.right.y + z * this.right.z) / d) * 0.85 * smooth(1, 10, d), -1, 1);
  }
  local(p: Point) {
    out.set(p.x - this.pos.x, p.y - this.pos.y, p.z - this.pos.z);
    if (out.lengthSq() < 1e-6) return out.set(0, 0, -1);
    return out.normalize().applyQuaternion(inv.copy(this.quat).invert());
  }
  private hill(p: Point, up: number, d: number) {
    dir.set(p.x - this.pos.x, p.y + up - this.pos.y, p.z - this.pos.z).normalize();
    return this.map!.raycastTerrain(from.copy(this.pos), dir, d - 15) >= 0;
  }
  shade(p: Point): number {
    const { map } = this, d = this.dist(p);
    if (!map || d < 30) return 0;
    if (d > 40 && this.hill(p, 1.5, d)) return this.hill(p, CREST_M, d) ? 1 : 0.5;
    dir.set(p.x - this.pos.x, p.y + 1.5 - this.pos.y, p.z - this.pos.z).normalize();
    const hit = map.raycastProps(from.copy(this.pos), dir, Math.min(NEAR_WALLS_M, d - OWN_WALLS_M), this.destroyed, true);
    return hit && hit.prop.half[1] > HOUSE_M && hit.prop.half[0] + hit.prop.half[2] > HOUSE_M ? 0.5 : 0;
  }
}

export const fall = (d: number, ref: number, exp: number): number => (d <= ref ? 0 : 20 * exp * Math.log10(d / ref));
export const thin = (d: number, reach: number): number => 30 * Math.max(0, (d / reach - 0.4) / 0.6) ** 2;
export const haze = (d: number): number => 20000 / (1 + (d / 220) ** 1.15);

interface Wave { at: Point; born: number; keep: boolean; arrive(d: number, when: number): void; }
const MAX_WAVES = 160, LOOK_AHEAD_S = 0.034;

export class Travel {
  private waves: Wave[] = [];
  private readonly ear: Ear;
  constructor(ear: Ear) { this.ear = ear; }
  get waiting(): number { return this.waves.length; }

  send(at: Point, born: number, arrive: (d: number, when: number) => void, keep = false) {
    if (this.waves.length >= MAX_WAVES) this.waves.splice(Math.max(0, this.waves.findIndex((w) => !w.keep)), 1);
    this.waves.push({ at, born, keep, arrive });
  }
  flush(now: number) {
    let k = 0;
    for (const w of this.waves) {
      const d = this.ear.dist(w.at), when = w.born + d / SOUND_MS;
      if (when > now + LOOK_AHEAD_S) this.waves[k++] = w;
      else if (now - when < 1) w.arrive(d, Math.max(now, when));
    }
    this.waves.length = k;
  }
  delay(s: number) { for (const w of this.waves) w.born += s; }
  clear() { this.waves.length = 0; }
}
