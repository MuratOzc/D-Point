import { Quaternion, Vector3 } from 'three';
import { Ear, Travel } from '../../src/sound/ear.ts';
import type { Stage } from '../../src/sound/stage.ts';
import type { Play } from '../../src/sound/voices.ts';
import type { V3, VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState, WorldState } from '../../src/core/types/state.ts';

export function stage(o: { own?: VehicleState; cabin?: Stage['cabin'] } = {}) {
  const played: Play[] = [], stopped: string[] = [], loops: string[] = [], quiet: [string, number][] = [], ear = new Ear(), travel = new Travel(ear);
  ear.place(new Vector3(), new Quaternion(), 0);
  const vehicles = new Map<number, VehicleState>(o.own ? [[o.own.id, o.own]] : []);
  const s = {
    voices: { play: (p: Play) => { played.push(p); return true; }, stop: (name: string) => { stopped.push(name); } }, loops: { want: (_k: number, name: string) => { loops.push(name); } },
    mix: { dip() {}, hush: (t: number) => quiet.push(['hush', t]), unhush: (t = 0) => quiet.push(['unhush', t]) },
    ear, travel, now: 0, dt: 1 / 60, world: { vehicles, shells: new Map(), burning: new Map(), destroyed: new Set(), phase: 'battle' } as unknown as WorldState, own: o.own ?? null, ownId: o.own?.id ?? null, me: 'me', team: 'blue', cabin: o.cabin ?? 'open',
  } as unknown as Stage;
  return { s, played, stopped, loops, quiet, names: () => played.map((p) => p.name) };
}
export const tank = (z: number, speed: number): VehicleState => ({ id: 1, defId: 'tiger1', alive: true, grounded: true, pos: new Vector3(0, 0, z), vel: new Vector3(0, 0, speed) }) as unknown as VehicleState;
export const hull = (id: number, defId: VehicleId, z: number, speed = 0, more: Partial<VehicleState> = {}) => ({ ...tank(z, speed), id, defId, quat: new Quaternion(), angVel: new Vector3(), activeWeapon: 0, weapons: [], ...more }) as unknown as VehicleState;
export const spot = (z: number): V3 => [0, 0, z];
