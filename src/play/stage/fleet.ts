import type { Object3D, PerspectiveCamera, Scene } from 'three';
import type { VehicleId } from '../../core/types/ids.ts';
import type { WorldState } from '../../core/types/state.ts';
import { DECALS } from '../../content/looks.ts';
import { getDef, roster } from '../../content/index.ts';
import { footing, rise } from '../../battle/ground/footing.ts';
import type { GameSession } from '../../battle/session.ts';
import { registerDynamicShadow, unregisterDynamicShadow } from '../../view/env/sky/csm.ts';
import { occlusion } from '../../view/gpu/occlusion.ts';
import type { Quality } from '../../view/gpu/quality.ts';
import { around } from '../../view/vehicles/air/pages.ts';
import { createRig } from '../../view/vehicles/index.ts';
import type { VehicleRig } from '../../view/vehicles/kit.ts';
import type { ViewMode } from '../hud/frame.ts';

const KEPT = 6;

export class Fleet {
  readonly rigs = new Map<number, VehicleRig>();
  readonly spares: VehicleRig[] = [];
  private readonly pool = new Map<VehicleId, VehicleRig[]>();
  private readonly scene: Scene;
  private readonly adopt: (o: Object3D) => void;
  private tick = 0;
  /** By vehicle, from a fleet that this one replaces. */
  worn: ReadonlyMap<number, number[]> = new Map();

  constructor(scene: Scene, adopt: (o: Object3D) => void) { this.scene = scene; this.adopt = adopt; }

  sync(s: GameSession, camera: PerspectiveCamera, quality: Quality, view: ViewMode, mine: number, told: typeof around.told, dt: number) {
    const { rigs, scene, pool } = this, { world: w, map } = s, low = quality.tier === 'low', tick = this.tick++;
    Object.assign(around, { world: w, map, told });
    let level = 0;
    const bare = (x: number, z: number) => map.height(x, z, level), heaped = (x: number, z: number) => map.height(x, z, level) + rise(x, z);
    for (const v of w.vehicles.values()) {
      level = v.pos.y;
      let r = rigs.get(v.id);
      if (!r) {
        const bin = pool.get(v.defId), reused = bin?.pop();
        if (reused && reused.reset(v.look)) {
          r = reused;
        } else {
          reused?.dispose();
          r = createRig(v.defId, v.look);
          r.enlist(quality.levels.shadows === 'high' || quality.levels.shadows === 'ultra');
        }
        const worn = this.worn.get(v.id);
        if (worn) r.wear = worn;
        rigs.set(v.id, r);
        this.adopt(r.root);
        registerDynamicShadow(r.root);
        scene.add(r.root);
      }
      if (!v.alive && r.setWreck(v.deathCause ?? 'crew', w.time - v.diedAt)) this.adopt(r.root);
      const def = getDef(v.defId), d2 = v.pos.distanceToSquared(camera.position);
      const stagger = low && dt > 0 && def.kind === 'ground' && v.id !== mine && camera.fov >= 45 && view !== 'sight' && view !== 'binocular' && d2 > 40000;
      if (stagger && ((v.id + tick) & 1) === 1) continue;
      r.update(v, stagger ? dt * 2 : dt, def.kind === 'ground' && d2 < (low ? 10000 : 90000) && footing(v, 5, map, w.destroyed) ? heaped : bare);
    }
    for (const [id, r] of rigs) {
      if (w.vehicles.has(id)) continue;
      rigs.delete(id);
      unregisterDynamicShadow(r.root);
      r.root.removeFromParent();
      const bin = pool.get(r.def.id);
      if ((bin?.length ?? 0) < KEPT) {
        if (bin) bin.push(r); else pool.set(r.def.id, [r]);
      } else {
        r.dispose();
      }
    }
  }

  hide(w: WorldState, mine: number) {
    for (const [id, r] of this.rigs) {
      if (id === mine || !occlusion.active) { r.setOccluded(false); continue; }
      const vs = w.vehicles.get(id);
      if (!vs) { r.setOccluded(false); continue; }
      const d = r.def.dims;
      if (r.def.kind === 'ground') {
        const hr = Math.hypot(d[0], d[2]) * 0.5 + 0.6;
        r.setOccluded(occlusion.isBoxHidden(vs.pos.x - hr, vs.pos.y - 0.5, vs.pos.z - hr, vs.pos.x + hr, vs.pos.y + d[1] + 0.8, vs.pos.z + hr));
      } else {
        const rad = Math.max(d[0], d[1], d[2]) * 0.75 + 2.5;
        r.setOccluded(occlusion.isHidden(vs.pos.x, vs.pos.y + d[1] * 0.5, vs.pos.z, rad));
      }
    }
  }

  get wear(): Map<number, number[]> { return new Map([...this.rigs].map(([id, r]) => [id, r.wear])); }
  buildSpares(w: WorldState) {
    const list = roster(w.era);
    for (const [kind, wreck] of [['ground', false], ['air', false], ['ground', true], ['air', true]] as const) {
      const d = list.find((x) => x.kind === kind);
      if (!d) continue;
      const r = createRig(d.id, { foliage: kind === 'ground' ? 3 : 0, decal: DECALS[0].id, paint: null });
      if (wreck) r.setWreck('crew');
      this.adopt(r.root);
      this.spares.push(r);
    }
  }
  dispose() {
    for (const r of [...this.rigs.values(), ...this.spares]) r.dispose();
    for (const bin of this.pool.values()) for (const r of bin) r.dispose();
    this.pool.clear();
  }
}
