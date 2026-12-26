import { asset } from '../core/files.ts';
import type { Rng } from '../core/math.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';
import type { VehicleKind } from '../core/types/ids.ts';
import type { Dress, VehicleLook } from '../core/types/state.ts';
import { paintOf } from './paints.ts';

export interface DecalInfo { id: string; kind: 'crew' | 'badge'; name: string; role: string; blurb: string; faces?: 'left' | 'right'; }
/** Pictures for the armour. Each is `public/assets/crew/<id>.webp`, crew also `<id>_portrait.webp`; `tools/crew.py` makes both from the paintings. */
export const DECALS: DecalInfo[] = [
  { id: 'mika', kind: 'crew', name: 'Mika', role: 'Loader', blurb: 'Swears the shells get lighter every time she yells at them.' },
  { id: 'captain_rei', kind: 'crew', name: 'Captain Rei', role: 'Commander', blurb: 'No barrage is an excuse to spill the tea.' },
  { id: 'sora', kind: 'crew', name: 'Sora', role: 'Pilot', blurb: 'Claims altitude fixes every problem except lost scarves.' },
  { id: 'tama', kind: 'crew', name: 'Tama', role: 'Driver', blurb: 'Treats every ditch as a launch ramp.' },
  { id: 'juno_9', kind: 'crew', name: 'Juno-9', role: 'Gunner', blurb: 'Counts to three, because two is rude and four wastes ammunition.' },
  { id: 'bruno', kind: 'crew', name: 'Bruno', role: 'Mechanic', blurb: 'Fixes a track in ninety seconds. Finding the socket takes three hours.' },
  { id: 'nadia', kind: 'crew', name: 'Nadia', role: 'Engineer', blurb: 'Builds a bridge before breakfast and blows it up before tea.' },
  { id: 'shark_mouth', kind: 'badge', faces: 'right', name: 'Shark mouth', role: 'Badge', blurb: 'Works on aircraft. Works better on people who see it too late.' },
  { id: 'black_cat_13', kind: 'badge', name: 'Black cat', role: 'Badge', blurb: 'Bad luck, delivered to the other side.' },
  { id: 'skeleton_cards', kind: 'badge', name: 'Last hand', role: 'Badge', blurb: 'He never folds.' },
  { id: 'lucky_dice', kind: 'badge', name: 'Lucky dice', role: 'Badge', blurb: 'For crews who call it aiming.' },
  { id: 'bomb_raccoon', kind: 'badge', name: 'Bomb raccoon', role: 'Badge', blurb: 'Found it. Keeping it.' },
  { id: 'anvil_bear', kind: 'badge', name: 'Anvil bear', role: 'Badge', blurb: 'Knows one solution, and it is heavy.' },
  { id: 'angry_hen', kind: 'badge', faces: 'right', name: 'Angry hen', role: 'Badge', blurb: 'You drove through her yard.' },
  { id: 'war_wasp', kind: 'badge', faces: 'left', name: 'War wasp', role: 'Badge', blurb: 'Nobody invited her to the picnic either.' },
  { id: 'spiky_hedgehog', kind: 'badge', faces: 'right', name: 'Hedgehog', role: 'Badge', blurb: 'Best armour in the forest, worst road manners.' },
  { id: 'teapot_of_doom', kind: 'badge', name: 'Teapot of doom', role: 'Badge', blurb: 'Captain Rei denies any involvement.' },
  { id: 'lightning_fist', kind: 'badge', name: 'Lightning fist', role: 'Badge', blurb: 'Knocks first, then rings the bell.' },
  { id: 'winged_spanner', kind: 'badge', name: 'Winged spanner', role: 'Badge', blurb: 'Thrown by every mechanic at least once.' },
];
export const decalUrl = (id: string): string => asset(`crew/${id}.webp`);
export const portraitUrl = (id: string): string => asset(`crew/${id}_portrait.webp`);
export const FOLIAGE_NAMES = ['No bushes', 'A few branches', 'Proper camouflage', 'Walking hedge'] as const;
export const FOLIAGE_CONCEALMENT = [1, 0.88, 0.76, 0.66] as const;

export function cleanDress(raw: unknown, kind: VehicleKind): Dress {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Dress>;
  const f = Number(r.foliage);
  return {
    foliage: kind === 'ground' && (f === 1 || f === 2 || f === 3) ? f : 0,
    decal: DECALS.some((d) => d.id === r.decal) ? r.decal! : null,
  };
}
export function cleanLook(raw: unknown, def: VehicleDef): VehicleLook {
  return { ...cleanDress(raw, def.kind), paint: paintOf((raw as Partial<VehicleLook> | null | undefined)?.paint)?.id ?? null };
}
export function botLook(rng: Rng, def: VehicleDef): VehicleLook {
  const r = rng.next(), k = def.kind === 'air' ? 0 : def.era === 'ww2' ? 1 : 0.4, foliage = r < 0.03 * k ? 3 : r < 0.24 * k ? 2 : r < 0.58 * k ? 1 : 0;
  return { foliage, decal: rng.chance(0.07) ? rng.pick(DECALS).id : null, paint: null };
}
