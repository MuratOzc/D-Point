import type { Era, MapId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { named, told } from '../../words/index.ts';
import { AIR, EVERYONE, GROUND, JET, MODERN_GROUND, PLANE, ROTOR, WW2_GROUND, type Tip } from './craft.ts';
import { MAP_TIPS, SMALL_TIPS } from './maps.ts';

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [out[i], out[k]] = [out[k]!, out[i]!]; }
  return out;
}
function craftTips(era: Era, def: VehicleDef): readonly Tip[] {
  if (def.kind === 'ground' || def.era !== era) return [...GROUND, ...(era === 'ww2' ? WW2_GROUND : MODERN_GROUND)];
  return [...AIR, ...(def.rotor ? ROTOR : PLANE), ...(era === 'modern' ? JET : [])];
}
/** Hints for a loading screen in the order to show them: the place, then the kind of vehicle, the vehicle itself, then the battle. */
export function tipsFor(map: MapId, era: Era, def: VehicleDef, random: () => number = Math.random, small = false): string[] {
  const own = def.era === era ? def.tips.filter((t) => !t.startsWith('Against it')).map((t) => `${named(def.name)}: ${named(t)}`) : [];
  const decks = [[...(small ? SMALL_TIPS : MAP_TIPS)[map], mapInfo(map).blurb], craftTips(era, def), own, EVERYONE].map((d) => shuffled<Tip>(d, random)), out: Tip[] = [];
  for (let i = 0; decks.some((d) => i < d.length); i++) for (const d of decks) if (i < d.length) out.push(d[i]!);
  return out.map((t) => (typeof t === 'string' ? told(t) : t()));
}
