import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Era, VehicleId } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { fielded, getDef } from '../../content/index.ts';
import { createRig } from '../vehicles/index.ts';
import type { VehicleRig } from '../vehicles/kit.ts';
import { stillState } from '../xray/subject.ts';
import { aim, findSpot, type Ground } from './spot.ts';

const PAIR: Record<Era, readonly [left: VehicleId, right: VehicleId]> = { ww2: ['tiger1', 'is1'], modern: ['leopard2a7', 't90m'] };
const SLEDS: readonly [left: VehicleId, right: VehicleId] = ['nkl26', 'nkl42'];
const APART_M = 6.6, HALF_M = 11.4, ROOM_M = 13, INWARD = 0.42, HIGH = 0.11, UPWARD = 0.3, WIDEST = 2.1;
const UP = new Vector3(0, 1, 0), right = new Vector3(), toCam = new Vector3(), mid = new Vector3(), n = new Vector3(), turn = new Quaternion();

/** One tank of each side, face to face, for the page on which the side is chosen. */
export class Duel {
  on = false;
  private ground: Ground | null = null;
  private era: Era = 'ww2';
  private sleds = false;
  private tanks: { rig: VehicleRig; state: VehicleState }[] = [];
  private azimuth = 0;

  attach(ground: Ground) { this.ground = ground; if (this.on) this.build(); }
  detach() { this.drop(); this.ground = null; }
  begin(era: Era, sleds = false) { this.on = true; this.era = era; this.sleds = sleds; this.build(); }
  end() { this.on = false; this.drop(); }
  private drop() { for (const { rig } of this.tanks) rig.dispose(); this.tanks = []; }

  private build() {
    const { ground } = this;
    this.drop();
    if (!ground) return;
    const { map } = ground, spot = findSpot(ground, map.spawns.blue.ground[1] ?? map.spawns.blue.ground[0], ROOM_M);
    this.azimuth = spot.camera;
    toCam.set(Math.sin(spot.camera), 0, Math.cos(spot.camera));
    right.crossVectors(UP, toCam);
    mid.set(spot.x, map.height(spot.x, spot.z), spot.z);
    (this.sleds ? SLEDS : PAIR[this.era]).forEach((id, i) => {
      const def = getDef(fielded(id, map.climate)), side = i ? 1 : -1, rig = createRig(def.id), state = stillState(def), x = spot.x + right.x * side * APART_M, z = spot.z + right.z * side * APART_M;
      const yaw = Math.atan2(-right.x * side, -right.z * side) + side * INWARD;
      state.pos.set(x, map.height(x, z), z);
      state.quat.setFromUnitVectors(UP, map.normal(x, z, n)).multiply(turn.setFromAxisAngle(UP, yaw));
      state.turretYaw = -side * INWARD * 0.6;
      state.gunPitch = 0.02;
      ground.adopt(rig.root);
      ground.scene.add(rig.root);
      this.tanks.push({ rig, state });
    });
  }
  pose(cam: PerspectiveCamera, dt: number): boolean {
    const { ground, azimuth: a } = this;
    if (!this.on || !ground || !this.tanks.length) return false;
    const { map } = ground, dist = HALF_M / (Math.tan((cam.fov * Math.PI) / 360) * Math.min(cam.aspect, WIDEST));
    for (const { rig, state } of this.tanks) rig.update(state, dt, (x, z) => map.height(x, z));
    cam.position.set(mid.x + Math.sin(a) * dist, mid.y + 1.4 + dist * HIGH, mid.z + Math.cos(a) * dist);
    cam.position.y = Math.max(cam.position.y, map.height(cam.position.x, cam.position.z) + 1.2);
    aim(cam, n.copy(mid).setY(mid.y + 1.4), 0, UPWARD);
    cam.updateMatrixWorld();
    return true;
  }
}
