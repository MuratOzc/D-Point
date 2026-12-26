import type { VehicleState } from '../../../core/types/state.ts';
import { known } from '../made/known.ts';
import type { CabinPose } from './interior.ts';

export const stick = known('stick', (pull: number, lean: number): CabinPose => (s) => [-s.stick.x * pull, 0, s.stick.z * lean]);
export const wheel = known('wheel', (turn: number): CabinPose => (s) => [0, 0, s.stick.z * turn]);
export const throttle = known('throttle', (closed: number, travel: number): CabinPose => (s) => [closed + Math.min(1.1, s.throttle) * travel, 0, 0]);
export const pedal = known('pedal', (push: number): CabinPose => (s: VehicleState) => [s.stick.y * push, 0, 0]);
export const gearLever = known('gearLever', (down: number, travel: number): CabinPose => (_, lever) => [down + lever * travel, 0, 0]);
export const hands = (pull: number, lean: number, [closed, travel]: [closed: number, travel: number], push: number): Record<'stick' | 'throttle' | 'pedal_l' | 'pedal_r', CabinPose> => ({ stick: stick(pull, lean), throttle: throttle(closed, travel), pedal_l: pedal(-push), pedal_r: pedal(push) });
