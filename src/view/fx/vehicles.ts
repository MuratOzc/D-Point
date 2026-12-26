import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import { GROUND_TRAITS } from '../../content/traits.ts';
import { AircraftFx, jets } from './aircraft.ts';
import { AirscrewFx, PlywoodFire } from './airscrew.ts';
import { BarrelSmoke } from './barrelSmoke.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import type { FxStage } from './stage.ts';
import { TrackDust } from './trackDust.ts';
import { leak, wake } from './toilet.ts';
import { VehicleFire } from './vehicleFire.ts';
import { health, layoutOf, put } from './vehicleLayout.ts';

class Fx {
  seen = 0;
  dead = 0;
  exhaust = 0;
  rpm = 0;
  lit = 0;
  readonly air: AircraftFx;
  readonly dust = new TrackDust();
  readonly barrels = new BarrelSmoke();
  readonly screw = new AirscrewFx();
  readonly wood = new PlywoodFire();
  readonly fire = new VehicleFire();
  constructor(gearDown: boolean) { this.air = new AircraftFx(gearDown); }
}
const _f = new THREE.Vector3(), _l = new THREE.Vector3();

export class VehicleFx {
  private readonly fx = new Map<number, Fx>();
  private tick = 0;

  update(s: FxStage, dt: number, vehicles: ReadonlyMap<number, VehicleState>, now: number, out: boolean) {
    this.tick++;
    if (dt <= 0) {
      for (const v of vehicles.values()) {
        const def = getDef(v.defId);
        if (v.alive && def.kind === 'air' && !def.thrust.prop) { _f.set(0, 0, 1).applyQuaternion(v.quat); jets(s, v, layoutOf(def), v.pos.distanceTo(s.cam), _f.x, _f.y, _f.z); }
      }
      return;
    }
    for (const v of vehicles.values()) {
      let f = this.fx.get(v.id);
      if (!f) this.fx.set(v.id, f = new Fx(v.gearDown));
      f.seen = this.tick;
      const def = getDef(v.defId), d = Math.hypot(v.pos.x - s.cam.x, v.pos.y - s.cam.y, v.pos.z - s.cam.z);
      if (!v.alive) f.dead = Math.max(f.dead + dt, now - v.diedAt);
      if (def.kind === 'air') { if (!out || !f.air.crashed) f.air.update(s, dt, v, def, d, f.dead, f.fire); }
      else if (v.alive) this.ground(s, dt, v, def, f, d);
      else if (!out) this.wreck(s, dt, v, def, f, d);
    }
    for (const [id, f] of this.fx) if (f.seen !== this.tick) this.fx.delete(id);
  }

  private ground(s: FxStage, dt: number, v: VehicleState, def: GroundDef, f: Fx, d: number) {
    const L = layoutOf(def), sp = s.sp;
    _f.set(0, 0, 1).applyQuaternion(v.quat);
    _l.set(1, 0, 0).applyQuaternion(v.quat);
    const fx = _f.x, fy = _f.y, fz = _f.z, lx = _l.x, lz = _l.z, load = Math.max(0, v.rpm - f.rpm) * 3 + Math.max(0, v.rpm - 0.55) * 0.9;
    f.rpm += (v.rpm - f.rpm) * Math.min(1, dt * 1.4);
    if (def.glides) wake(s, dt, v, d);
    else if (d < 420) {
      const { engine, fuel } = GROUND_TRAITS[def.id], turbine = engine === 'turbine', petrol = fuel === 'petrol';
      f.exhaust += dt * (turbine ? 3 : def.airscrew ? 1.6 : 4 + v.rpm * 9) * s.density * (d > 160 ? 0.45 : 1);
      while (f.exhaust > 1) {
        f.exhaust--;
        const e = L.exhaust[Math.floor(Math.random() * L.exhaust.length)], p = put(v, e), side = Math.abs(e[0]) > def.dims[0] * 0.4 ? Math.sign(e[0]) : 0, t = petrol ? 0.32 : rand(0.1, 0.22), jet = 1.6 + v.rpm * 4.5;
        sp.add(LIT, p.x, p.y, p.z, rand(0.8, 2.1), 0).vel(v.vel.x * 0.55 + (side ? lx * side : -fx) * jet, 0.6 + v.rpm, v.vel.z * 0.55 + (side ? lz * side : -fz) * jet).size(0.1, rand(0.6, 1.1) + load * 0.5, 2).move(2.6, 0.7, 1, 0.6)
          .rgb(t, t, t * (petrol ? 1.04 : 0.98)).fade(Math.min(0.75, (turbine ? 0.05 : petrol ? 0.12 : 0.17) + load * (turbine ? 0.05 : petrol ? 0.25 : 0.5)), 0.08, 0.1).tile('wisp').spin(srand());
      }
      if (d < 130) { const p = put(v, L.exhaust[0]); s.ds.haze(p.x, p.y, p.z, -fx * 0.35, 0.94, -fz * 0.35, turbine ? 1.5 : 0.8, turbine ? 1.3 : 0.5, turbine ? 1.5 : 0.7); }
    }
    else if (d < 2500 && load > 0.3 && !def.airscrew) {
      f.exhaust += dt * 4;
      while (f.exhaust > 1) {
        f.exhaust--;
        const p = put(v, L.exhaust[0]), t = rand(0.07, 0.14);
        sp.add(LIT, p.x, p.y, p.z, rand(2.5, 5), 1).vel(v.vel.x * 0.4 - fx * 2, rand(1, 2.2), v.vel.z * 0.4 - fz * 2).size(0.6, rand(1.8, 3), 1.8).move(1.4, 0.5, 1, 0.6).rgb(t, t, t).fade(Math.min(0.7, 0.25 + load * 0.4), 0.06, 0.15).tile('billow').spin(srand() * 0.6);
      }
    }
    if (def.airscrew) f.screw.update(s, dt, v, def, d);
    if (!def.skis) f.dust.update(s, dt, v, def, d, fx, fy, fz, lx, lz);
    f.barrels.update(s, dt, v, def, L.tubes, d);
    const eng = health(v, L.engineIdx);
    if (eng < 0.55 && v.fire <= 0) f.fire.smoulder(s, dt, v, L.engine, eng);
    if (v.fire > 0 && def.airscrew) f.wood.update(s, dt, v, def, (f.lit += dt), d);
    else if (v.fire > 0) f.fire.burn(s, dt, v, d, L.engine, 0.75 + Math.min(0.5, v.fire * 0.05));
    else f.lit = 0;
  }
  private wreck(s: FxStage, dt: number, v: VehicleState, def: GroundDef, f: Fx, d: number) {
    if (v.deathCause === 'drowned') return;
    if (def.glides) leak(s, dt, v, f.dead, d);
    else if (def.airscrew) f.wood.update(s, dt, v, def, f.dead, d);
    else f.fire.wreck(s, dt, v, layoutOf(def), f.dead, d);
  }
}
