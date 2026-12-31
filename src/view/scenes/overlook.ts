import { Vector3, type PerspectiveCamera } from 'three';
import type { Team } from '../../core/types/ids.ts';
import type { BattleMap } from '../../world/types.ts';

const HEIGHT = 0.64, BEHIND = 2.12, AHEAD = 0.386, SIDE = 0.84, FARTHER = 1.06, TRIES = 24;
const UP = new Vector3(0, 1, 0), look = new Vector3(), p = new Vector3();
type Land = Pick<BattleMap, 'spawns' | 'zones' | 'height'>;

/** The land seen from above and behind the own starts, wide enough for every start and every site. */
export class Overlook {
  readonly fov = 38;
  on = false;
  onPose: ((camera: PerspectiveCamera) => void) | null = null;
  private map: Land | null = null;
  private team: Team = 'blue';
  private back = 1;
  private aspect = 0;

  begin(map: Land, team: Team) { this.on = true; this.map = map; this.team = team; this.aspect = 0; }
  end() { this.on = false; this.map = this.onPose = null; }

  private stand(cam: PerspectiveCamera, map: Land) {
    const starts = map.spawns[this.team].ground, mean = (list: readonly { x: number; z: number }[], k: 'x' | 'z') => list.reduce((n, s) => n + s[k], 0) / list.length;
    const cx = mean(map.zones, 'x'), cz = mean(map.zones, 'z'), dx = mean(starts, 'x') - cx, dz = mean(starts, 'z') - cz;
    look.set(cx + dx * AHEAD, 0, cz + dz * AHEAD);
    look.y = map.height(look.x, look.z);
    const far = BEHIND - AHEAD, off = Math.hypot(dx, dz) * HEIGHT;
    cam.position.set(look.x + dx * far * this.back, look.y + off * this.back, look.z + dz * far * this.back);
    cam.up.copy(UP);
    cam.lookAt(look);
    cam.updateMatrixWorld();
  }
  private fits(cam: PerspectiveCamera, map: Land) {
    const wide = Math.tan((this.fov * Math.PI) / 360) * Math.min(cam.aspect, 240 / 108) * SIDE;
    return [...map.spawns[this.team].ground, ...map.zones].every((s) => { p.set(s.x, map.height(s.x, s.z), s.z).applyMatrix4(cam.matrixWorldInverse); return Math.abs(p.x) < -p.z * wide; });
  }
  pose(cam: PerspectiveCamera): boolean {
    const { map } = this;
    if (!this.on || !map) return false;
    if (cam.aspect !== this.aspect) {
      this.aspect = cam.aspect;
      this.back = 1;
      for (let i = 0; i < TRIES; i++) { this.stand(cam, map); if (this.fits(cam, map)) break; this.back *= FARTHER; }
    } else this.stand(cam, map);
    if (cam.fov !== this.fov) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    this.onPose?.(cam);
    return true;
  }
}
