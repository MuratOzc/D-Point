import type { AirDef, GroundDef, VehicleDef } from '../core/types/vehicles.ts';
import type { AirId, Climate, Era, GroundId, Team, VehicleId } from '../core/types/ids.ts';
import type { WorldState } from '../core/types/state.ts';
import { AIRCRAFT } from './air/index.ts';
import { BLOC } from './blocs.ts';
import { MODERN_GROUND } from './modern/index.ts';
import { WW2_GROUND } from './ww2/index.ts';

export const GROUND_IDS: Record<Era, GroundId[]> = {
  ww2: ['t34_85', 'sherman76', 'panther_g', 'tiger1', 'panzer4h', 'kv2', 'jagdpanther', 'm18', 'wirbelwind', 'm24', 'su100', 'stug3g', 'puma', 'is1', 'm19', 'brummbar', 'm26', 'nkl26', 'nkl42', 'toilet'],
  modern: ['m1a2', 'leopard2a7', 't90m', 'challenger2', 'bmp2m', 'm2a3', 'centauro', 'sprutsd', 'gepard', 'tunguska', 't80bvm', 't72b3m'],
};
export const AIR_IDS: Record<Era, AirId[]> = {
  ww2: ['p51d', 'bf109k', 'fw190a8', 'la7', 'il2m', 'hs129', 'b29', 'he177'],
  modern: ['f16c', 'su27', 'a10c', 'su25', 'b2', 'tu160', 'ah64d', 'ka52'],
};
const table = new Map<VehicleId, VehicleDef>([...WW2_GROUND, ...MODERN_GROUND, ...AIRCRAFT].map((d) => [d.id, d]));
export const getDef = (id: VehicleId): VehicleDef => {
  const d = table.get(id);
  if (!d) throw new Error(`unknown vehicle ${id}`);
  return d;
};
export const fielded = (id: VehicleId, climate: Climate): VehicleId => { const d = getDef(id); return (climate === 'snow' && d.kind === 'ground' && d.winterId) || id; };
const summer = new Map<VehicleId, VehicleId>([...table.values()].flatMap((d) => (d.kind === 'ground' && d.winterId ? [[d.winterId, d.id] as const] : [])));
export const picked = (id: VehicleId): VehicleId => summer.get(id) ?? id;
export const isVehicleId = (x: unknown): x is VehicleId => table.has(x as VehicleId);
export const getGround = (id: GroundId): GroundDef => getDef(id) as GroundDef;
export const getAir = (id: AirId): AirDef => getDef(id) as AirDef;
export const roster = (era: Era): VehicleDef[] => [...GROUND_IDS[era], ...AIR_IDS[era]].map(getDef);
export const startsForward = (d: VehicleDef): boolean => d.kind === 'ground' || !!d.rotor;
export const isSled = (d: VehicleDef): boolean => d.kind === 'ground' && !!d.airscrew;
export const isJoke = (d: VehicleDef): boolean => d.kind === 'ground' && !!d.glides;
type Rules = Pick<WorldState, 'era' | 'sleds' | 'blocs'>;
const serves = (w: Rules, team: Team, d: VehicleDef) => !w.blocs || BLOC[w.blocs[team]].nations.includes(d.nation);
export const mayField = (w: Rules, team: Team, d: VehicleDef): boolean => isSled(d) || (!w.sleds && (isJoke(d) || serves(w, team, d)));
export const enlisted = (w: Rules, team: Team): VehicleDef[] => roster(w.era).filter((d) => mayField(w, team, d));
export const NUKE_KILLS = 10;
const NUKE_CARRIERS: Record<Era, readonly [AirId, ...AirId[]]> = { ww2: ['b29', 'he177'], modern: ['b2', 'tu160'] };
export const nukeCarrier = (w: Rules, team: Team): AirId => NUKE_CARRIERS[w.era].find((id) => serves(w, team, getDef(id))) ?? NUKE_CARRIERS[w.era][0];
