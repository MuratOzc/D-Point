import type { AirDef, GroundDef } from '../../../../core/types/vehicles.ts';
import type { VehicleId } from '../../../../core/types/ids.ts';
import { getDef } from '../../../../content/index.ts';
import { type Scene, ramp } from './scene.ts';

export function drive(id: VehicleId, interior = false): Scene {
  const def = getDef(id) as GroundDef, top = def.topKmh / 3.6;
  return {
    sec: 22, era: def.era, build(s) {
      const v = s.mine(id);
      s.interior = interior;
      s.each = (dt, t) => {
        const sp = top * ramp(t, [[4, 0], [8, 0.3], [9, 0.33], [13, 0.65], [16, 0.9], [18, 0.9], [21, 0.25], [22, 0.2]]);
        const saw = t < 4 ? 0.2 : t < 8 ? ramp(t, [[4, 0.25], [8, 0.95]]) : t < 13 ? ramp(t, [[8, 0.95], [8.3, 0.5], [13, 0.97]]) : t < 18 ? ramp(t, [[13, 0.97], [13.3, 0.6], [16, 1]]) : ramp(t, [[18, 1], [21, 0.4], [22, 0.3]]);
        v.gear = t < 8 ? 1 : t < 13 ? 2 : 3;
        v.rpm += (saw - v.rpm) * Math.min(1, dt * 6);
        const turn = t > 10 && t < 12.5 ? 1.8 : 0;
        v.trackL = sp - turn; v.trackR = sp + turn;
        v.vel.set(0, 0, sp);
        if (t > 1 && t < 3) v.turretYaw += (def.turret.traverseDegS * Math.PI * dt) / 180;
      };
    },
  };
}
function firing(id: VehicleId, weapon: number, interior: boolean, seconds = 1.6): Scene {
  const def = getDef(id);
  return {
    sec: def.weapons[weapon].kind === 'cannon' ? Math.min(12, def.weapons[weapon].reloadS + 3) : seconds + 4, era: def.era, build(s) {
      const v = s.mine(id);
      if (def.kind === 'air') { v.vel.set(0, 0, def.cornerMs); v.pos.y = 300; v.grounded = false; }
      s.interior = interior;
      if (def.weapons[weapon].kind === 'cannon') s.at(1, () => s.shot(v, weapon)); else s.burst(v, weapon, 1, seconds);
    },
  };
}
function flying(id: VehicleId, interior = false): Scene {
  const def = getDef(id) as AirDef;
  return {
    sec: 20, era: def.era, build(s) {
      const v = s.mine(id, [0, 400, 0]);
      s.interior = interior;
      v.grounded = false;
      s.each = (dt, t) => {
        const th = ramp(t, [[3, 0.3], [7, 1], [20, 1]]);
        v.throttle = th;
        v.rpm += (0.25 + 0.75 * th - v.rpm) * Math.min(1, dt * 3);
        v.afterburner = !def.thrust.prop && def.thrust.wet > def.thrust.dry && t > 9 && t < 15;
        v.vel.set(0, 0, def.vne * ramp(t, [[0, 0.4], [7, 0.55], [15, 0.85], [17, 0.3], [20, 0.26]]));
        v.aoa = t > 17 ? 0.33 : 0.03;
      };
    },
  };
}
function passing(id: VehicleId, miss: number, speed: number, height = 60): Scene {
  return {
    sec: 16, era: getDef(id).era, build(s) {
      s.camera.position.set(0, 3, 0);
      const v = s.vehicle(id, [-speed * 7, height, -miss], 'red', Math.PI / 2);
      v.grounded = getDef(id).kind === 'ground';
      v.rpm = 1; v.throttle = 1; v.trackL = v.trackR = getDef(id).kind === 'ground' ? speed : 0;
      v.vel.set(speed, 0, 0);
    },
  };
}

function hovering(id: VehicleId): Scene {
  const def = getDef(id) as AirDef;
  return {
    sec: 30, era: def.era, build(s) {
      const v = s.mine(id, [0, 40, 0]);
      v.rpm = 0;
      v.grounded = true;
      s.each = (_dt, t) => {
        v.rpm = ramp(t, [[0, 0.1], [6, 1], [30, 1]]);
        v.throttle = ramp(t, [[6, 0.1], [8, 0.75], [11, 0.65], [15, 0.95], [17, 0.35], [21, 0.4], [23, 0.7], [30, 0.8]]);
        v.grounded = t < 7.5;
        v.vel.set(0, ramp(t, [[7.5, 0], [8.5, 4], [11, 0], [16.5, 0], [17.5, -3.5], [21, -3], [22, 0], [30, 0]]), ramp(t, [[10, 0], [16, 70], [18, 38], [21, 28], [24, 45], [30, 50]]));
        v.gLoad = ramp(t, [[25.5, 1], [26.5, 1.9], [28.5, 1.8], [29.5, 1]]);
        s.interior = t > 22.5;
      };
    },
  };
}
function arriving(id: VehicleId): Scene {
  return {
    sec: 45, era: getDef(id).era, build(s) {
      s.camera.position.set(0, 3, 0);
      const v = s.vehicle(id, [-1600, 45, -60], 'red', Math.PI / 2);
      v.grounded = false;
      v.rpm = 1; v.throttle = 0.8;
      v.vel.set(65, 0, 0);
    },
  };
}

export const VEHICLES: Record<string, Scene> = {
  tiger_drive: drive('tiger1'), t34_drive: drive('t34_85'), m1a2_drive: drive('m1a2'), leo_drive: drive('leopard2a7'), centauro_drive: drive('centauro'), nkl_wheels: drive('nkl26'), nkl_skis: { ...drive('nkl26s'), map: 'snow' }, nkl_pass: passing('nkl26', 12, 17, 0), nkl_rockets: firing('nkl42', 1, false, 1), jpz_drive: drive('jagdpanther'), tiger_sight: drive('tiger1', true), m1a2_sight: drive('m1a2', true),
  tiger_fire: firing('tiger1', 0, false), tiger_fire_sight: firing('tiger1', 0, true), m1a2_fire: firing('m1a2', 0, false), m1a2_fire_sight: firing('m1a2', 0, true), t90_fire_sight: firing('t90m', 0, true), kv2_fire: firing('kv2', 0, false),
  tiger_mg: firing('tiger1', 1, false, 2), tiger_mg_sight: firing('tiger1', 1, true, 2), bmp_auto: firing('bmp2m', 0, false, 2), gepard_auto: firing('gepard', 0, false, 1.6), wirbel_auto: firing('wirbelwind', 0, false, 1.6), m2_mg: firing('sherman76', 2, false, 2),
  gau8: firing('a10c', 0, false, 1.5), m61: firing('f16c', 0, false, 1.2), p51_guns: firing('p51d', 0, false, 1.6), bf_guns: firing('bf109k', 0, true, 1.6), su27_guns: firing('su27', 0, false, 1.2),
  f16_fly: flying('f16c'), f16_cockpit: flying('f16c', true), a10_fly: flying('a10c'), p51_fly: flying('p51d'), b29_fly: flying('b29'), p51_cockpit: flying('p51d', true),
  ah64_fly: hovering('ah64d'), ah64_pass: arriving('ah64d'), ka52_fly: hovering('ka52'), ka52_pass: arriving('ka52'),
  f16_pass: passing('f16c', 80, 220), p51_pass: passing('p51d', 60, 150), tiger_pass: passing('tiger1', 12, 9, 0),
};
