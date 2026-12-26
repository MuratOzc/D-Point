import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import { GROUND_IDS, getGround } from '../../src/content/index.ts';
import { GroundView, type Rays, type Seat } from '../../src/play/camera/groundView.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { FIT, makeVehicle, testMap } from './dynamics.ts';

export const NONE: ReadonlySet<number> = new Set<number>(), DT = 1 / 60;
export const GROUND = [...GROUND_IDS.ww2, ...GROUND_IDS.modern].map(getGround);
const WALL_M = 500;
export const arena: Rays = {
  cast: (from, dir, max) => {
    const a = dir.x ** 2 + dir.z ** 2, b = from.x * dir.x + from.z * dir.z, wall = (-b + Math.sqrt(b * b - a * (from.x ** 2 + from.z ** 2 - WALL_M ** 2))) / a, ground = dir.y < 0 ? from.y / -dir.y : Infinity, d = Math.min(wall, ground);
    return d <= max ? d : -1;
  },
  height: () => 0,
  wall: (_from, _dir, max) => max,
};
export const at = (deg: number) => new Vector3(Math.sin(deg * DEG) * WALL_M, 6, Math.cos(deg * DEG) * WALL_M);

export function crew(def: GroundDef, moving = 0) {
  const v = makeVehicle(def), view = new GroundView(new Vector3(0, 0, 1), new Vector3(0, 0, 1), arena), map = testMap(), input = neutralInput();
  view.reset(v, def);
  let seat: Seat = 'chase';
  const pos = new Vector3(), quat = new Quaternion(), out = new Vector3();
  const self = {
    v, view, get seat() { return seat; },
    lookAt(p: Vector3) { for (let i = 0; i < 6; i++) { view.focus(seat, v, def, out); view.place(seat, v, def, 3, pos, quat); view.look.copy(p).sub(pos).normalize(); } },
    run(s: number, bino = false) {
      for (let i = 0; i < s / DT; i++) {
        seat = view.raise(bino, seat, v, def);
        view.turn(seat, 0, 0, 3, v, def, DT);
        input.throttle = moving;
        input.aim.copy(view.command(seat, false, v, def));
        stepGround(v, def, input, FIT, map, NONE, [], 0, DT);
      }
    },
    shift() { seat = view.toggleSight(seat, v, def); },
    seen() { return view.focus(seat, v, def, out) < 0 ? null : out.clone(); },
    gunOff(p: Vector3) { return view.sightDir(v, def, out).angleTo(p.clone().sub(v.pos)) / DEG; },
  };
  return self;
}
export const near = (p: Vector3 | null, q: Vector3, m: number, what: string) => assert.ok(p && p.distanceTo(q) < m, `${what}: ${p ? p.toArray().map((x) => x.toFixed(1)).join(', ') : 'sky'} instead of ${q.toArray().join(', ')}`);
