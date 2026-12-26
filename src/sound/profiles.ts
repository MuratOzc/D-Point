import type { VehicleId } from '../core/types/ids.ts';
import { airTraits, groundTraits, type AirVoice, type GroundVoice, type GunLoop } from '../content/traits.ts';

export type { AirVoice, GroundVoice, GunLoop, Motor, RotorVoice } from '../content/traits.ts';
export const groundVoice = (id: VehicleId): GroundVoice | null => groundTraits(id)?.voice ?? null;
export const airVoice = (id: VehicleId): AirVoice | null => airTraits(id)?.voice ?? null;
export const gunLoop = (id: VehicleId): GunLoop | null => (groundTraits(id) ?? airTraits(id))?.gunLoop ?? null;
