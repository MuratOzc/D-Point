import { Vector3, type PerspectiveCamera } from 'three';
import { DEG, clamp, damp, smooth } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { V3 } from '../../core/types/ids.ts';
import { nukeAt } from '../../battle/explosions.ts';

const UP = new Vector3(0, 1, 0), eye = new Vector3(), to = new Vector3();
const NEAR_M = 1700, FAR_M = 3200, PULL_S = 13, TURN = 0.9 * DEG, FOV = 52, SIDES = 24;

export class NukeView {
  on = false;
  t = 0;
  readonly origin = new Vector3();
  private az = 0;
  private low = 0;
  private floor = 0;

  start(at: V3, map: BattleMap, sun: Vector3) {
    this.on = true;
    this.t = 0;
    this.origin.set(at[0], Math.max(map.height(at[0], at[2]), map.waterLevel), at[2]);
    const light = Math.atan2(sun.x, sun.z);
    let best = -Infinity;
    for (let i = 0; i < SIDES; i++) {
      const az = (i / SIDES) * Math.PI * 2, x = this.origin.x + Math.sin(az) * NEAR_M, z = this.origin.z + Math.cos(az) * NEAR_M;
      const ground = this.ground(map, az, NEAR_M), y = Math.max(ground + 45, this.origin.y + 60);
      let need = y;
      for (let r = 100; r < NEAR_M; r += 50) {
        const g = this.ground(map, az, r) + 14, k = r / NEAR_M;
        need = Math.max(need, (g - (this.origin.y + 60) * (1 - k)) / k);
      }
      const inside = Math.max(Math.abs(x), Math.abs(z)) / map.airHalf, over = Math.hypot(x, z) / map.groundHalf;
      const score = -(need - y) / 40 - Math.max(0, need - ground - 120) / 60 - Math.max(0, inside - 0.8) * 20 - over * 0.8 + Math.abs(Math.sin(az - light)) * 0.8 - Math.cos(az - light) * 0.3;
      if (score > best) { best = score; this.az = az; this.floor = this.low = need; }
    }
  }
  stop() { this.on = false; }
  private ground(map: BattleMap, az: number, r: number) {
    const x = this.origin.x + Math.sin(az) * r, z = this.origin.z + Math.cos(az) * r;
    return Math.max(map.height(x, z), map.waterLevel);
  }
  place(cam: PerspectiveCamera, map: BattleMap, dt: number) {
    this.t += dt;
    const { t, origin } = this, r = NEAR_M + (FAR_M - NEAR_M) * smooth(1.5, PULL_S * 1.6, t), az = this.az + TURN * t;
    eye.set(origin.x + Math.sin(az) * r, 0, origin.z + Math.cos(az) * r);
    let floor = this.low;
    for (let k = -2; k <= 2; k++) floor = Math.max(floor, this.ground(map, az + k * 0.02, r) + 40);
    this.floor = Math.max(damp(this.floor, floor, 2, dt), this.ground(map, az, r) + 12);
    eye.y = this.floor + 240 * smooth(3, PULL_S * 1.4, t);
    const top = Math.atan2(nukeAt(t).topM + origin.y - eye.y, r) / DEG, tilt = clamp(top * 1.25 - FOV / 2, 3.5, 40);
    to.set(origin.x - eye.x, 0, origin.z - eye.z).normalize().multiplyScalar(Math.cos(tilt * DEG)).setY(Math.sin(tilt * DEG));
    cam.position.copy(eye);
    cam.up.copy(UP);
    cam.lookAt(to.add(eye));
    return FOV;
  }
}
