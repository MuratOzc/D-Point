import * as THREE from 'three';
import { clamp, damp } from '../../../../core/math.ts';
import type { GroundDef } from '../../../../core/types/vehicles.ts';
import type { V3 } from '../../../../core/types/ids.ts';
import type { VehicleState } from '../../../../core/types/state.ts';
import { hung } from '../../../../battle/match/fire.ts';
import { known, named } from '../../made/known.ts';
import type { AnimatedNode, MovingParts, VehicleModel } from '../../model.ts';
import { slump } from '../../slump.ts';

export const AXLE_Z = 1.5, AXLE_Y = 0.36, HINGE: V3 = [0.37, 0.38, 0], STRUT_LOW: V3 = [0.72, 0.42, 0];
const TAU = Math.PI * 2, UP_M = 0.13, DOWN_M = -0.1;
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

interface Foot { side: 1 | -1; end: 1 | -1; pivot: V3; }
function lying(foot: THREE.Object3D, { side, end, pivot }: Foot, s: VehicleState, def: GroundDef): boolean {
  const off = (side > 0 ? 0 : 1) + (end > 0 ? 0 : 2) === s.id % 4, flat = off && !def.skis;
  _p.set(pivot[0] + (off ? side * (def.skis ? 0.5 : 0.62) : side * 0.05), flat ? 0.075 : pivot[1], pivot[2] + (off ? end * 0.28 : 0));
  _q.setFromEuler(_e.set(0, off ? side * end * 0.55 : side * end * 0.12, flat ? side * (Math.PI / 2) : side * -0.05, 'YXZ'));
  _m.compose(_p, _q, _s).premultiply(new THREE.Matrix4().copy(slump(s, def, s.deathCause ?? 'crew').hull).invert()).decompose(foot.position, foot.quaternion, _p);
  return off;
}

export interface Corner { side: 1 | -1; end: 1 | -1; foot: AnimatedNode; arm: AnimatedNode; strut: AnimatedNode; top: V3; }
export const moving = known('moving', (list: readonly Corner[], prop: AnimatedNode, disc: AnimatedNode) => ({ def: vehicle, nodes }: MovingParts): ((s: VehicleState, dt: number, first: boolean, height?: (x: number, z: number) => number) => void) => {
  const def = vehicle as GroundDef, objOf = (n: AnimatedNode) => nodes.find((x) => x.def === n)!.obj, skis = !!def.skis, FOOT_X = def.running.gauge / 2, R = def.running.wheelRadius, drive = def.modules.flatMap((m, i) => (m.type === 'engine' || m.type === 'transmission' ? [i] : []));
  const feet = list.map((c) => ({ c, foot: objOf(c.foot), arm: objOf(c.arm), strut: objOf(c.strut), up: 0, tilt: 0, spin: 0, gone: def.modules.findIndex((m) => m.type === (c.side > 0 ? 'track_l' : 'track_r')) })), propObj = objOf(prop), discObj = objOf(disc);
  for (const f of feet) f.strut.matrixAutoUpdate = false;
  propObj.rotation.z = -1.27;
  let yaw = NaN, steer = 0, run = -1, time = 0;
  const brace = (f: (typeof feet)[number], swing: number) => {
    const { side } = f.c;
    _a.set(side * (STRUT_LOW[0] - f.c.top[0]), STRUT_LOW[1] - f.c.top[1], -f.c.top[2]);
    _b.set(side * (HINGE[0] + (STRUT_LOW[0] - HINGE[0]) * Math.cos(swing) - f.c.top[0]), HINGE[1] + (STRUT_LOW[0] - HINGE[0]) * Math.sin(swing) + (STRUT_LOW[1] - HINGE[1]) - f.c.top[1], -f.c.top[2]);
    const rest = _a.length(), len = _b.length();
    _q.setFromUnitVectors(Y, _a.divideScalar(rest));
    _m.makeRotationFromQuaternion(_q2.copy(_q).invert()).premultiply(_r.makeScale(1, len / rest, 1)).premultiply(_r.makeRotationFromQuaternion(_q.setFromUnitVectors(Y, _b.divideScalar(len))));
    f.strut.matrix.copy(_m).setPosition(f.c.strut.pivot[0], f.c.strut.pivot[1], f.c.strut.pivot[2]);
    f.strut.matrixWorldNeedsUpdate = true;
  };
  return (s, dt, _first, height) => {
    time += dt;
    const { x, y, z, w } = s.quat, now = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), u = _p.set(0, 0, 1).applyQuaternion(s.quat).dot(s.vel), turn = Number.isNaN(yaw) || dt <= 0 ? 0 : Math.atan2(Math.sin(now - yaw), Math.cos(now - yaw)) / dt;
    yaw = now;
    const want = s.alive ? (Math.abs(u) > 1.5 ? Math.atan((turn / u) * AXLE_Z) : (s.stick?.y ?? 0) * 0.3) : steer;
    steer = damp(steer, clamp(want, -0.34, 0.34), 7, dt);
    if (!s.alive && !height) {
      for (const f of feet) {
        const off = lying(f.foot, { side: f.c.side, end: f.c.end, pivot: f.c.foot.pivot }, s, def), swing = off ? -0.35 : Math.atan2(f.foot.position.y - f.c.foot.pivot[1], FOOT_X - HINGE[0]);
        f.arm.quaternion.setFromAxisAngle(Z, f.c.side * swing);
        f.strut.visible = !off && f.c.end > 0;
        if (f.strut.visible) brace(f, swing);
      }
      propObj.visible = discObj.visible = false;
      return;
    }
    for (const f of feet) {
      const { side, end } = f.c, broken = (s.modules[f.gone]?.hp ?? 1) <= 0, reach = skis ? 0.85 : 0.1;
      let up = s.alive ? 0 : 0.065, tilt = 0;
      if (height) {
        const at = (dz: number) => { _p.set(side * FOOT_X, 0, end * AXLE_Z + dz).applyQuaternion(s.quat).add(s.pos); return height(_p.x, _p.z) - _p.y; }, fore = at(reach), aft = at(-reach);
        up = clamp(Math.max((fore + aft) / 2, at(0)), DOWN_M, UP_M);
        if (skis) { tilt = up <= DOWN_M ? -0.1 : clamp(-Math.atan2(fore - aft, reach * 2), -0.3, 0.3); up += Math.sin(time * 31 + end * 2 + side) * Math.min(0.006, Math.abs(u) * 0.0004); }
      }
      f.up = height ? damp(f.up, up, 18, dt) : up;
      f.tilt = damp(f.tilt, tilt, 12, dt);
      f.spin = (f.spin + ((side > 0 ? s.trackL : s.trackR) * dt) / R) % TAU;
      f.foot.position.y = f.c.foot.pivot[1] + f.up;
      f.foot.quaternion.setFromAxisAngle(Y, broken && end > 0 ? side * 0.62 : steer * end);
      if (broken) f.foot.quaternion.multiply(_q2.setFromAxisAngle(Z, -side * (skis ? 0.3 : 0.42)));
      f.foot.quaternion.multiply(_q2.setFromAxisAngle(X, skis ? f.tilt : f.spin));
      const swing = Math.atan2(f.up, FOOT_X - HINGE[0]);
      f.arm.quaternion.setFromAxisAngle(Z, side * swing);
      brace(f, swing);
    }
    const fit = s.alive && drive.every((i) => (s.modules[i]?.hp ?? 1) > 0), pull = fit ? Math.max(s.rpm ?? 0, Math.abs(s.throttle) * 0.9) : 0;
    run = run < 0 ? pull : run + (pull - run) * (1 - Math.exp(-dt * (pull > run ? 1.8 : 0.7)));
    const fast = run > 0.3;
    propObj.visible = !fast;
    discObj.visible = fast;
    (fast ? discObj : propObj).rotateOnAxis(Z, (fast ? 11 : run * 130) * dt);
  };
});
export const movingWithRockets = known('movingWithRockets', (drive: NonNullable<VehicleModel['animate']>, rockets: readonly AnimatedNode[], weapon: number): NonNullable<VehicleModel['animate']> => (parts) => {
  const go = drive(parts), hanging = rockets.map((r) => parts.nodes.find((n) => n.def === r)!.obj);
  return (v, dt, first, height) => { go(v, dt, first, height); const st = v.weapons[weapon], there = st && hung(parts.def.weapons[weapon]!, st); hanging.forEach((o, i) => { o.visible = v.alive && there?.[i] !== false; }); };
});

function film(): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  m.userData.dry = true;
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\nvec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey = () => 'nkl-film';
  return m;
}
export const sledMaterials = named<NonNullable<VehicleModel['materials']>>('sledMaterials', (_, wreck) => ({ blur: wreck ? new THREE.MeshBasicMaterial({ visible: false }) : film() }));
