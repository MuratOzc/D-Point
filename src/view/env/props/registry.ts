import type { PropKind } from '../../../world/types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import { pier, pillar, viaduct } from './decks.ts';
import type { Kit } from './kit.ts';

export interface Site { ground(u: number, v: number): number; water: number; }
export type Maker = (half: V3, variant: number, seed: number, lod: number, site: Site) => Kit;
export interface PropArt {
  make: Maker;
  wreck?: Maker;
  shared?: { variants: number; seeds?: number; base?: V3 };
  range: readonly [number, number];
  topple?: boolean;
}

export const PROP_ART: Partial<Record<PropKind, PropArt>> = {
  viaduct: { make: viaduct, range: [300, 9000] },
  pillar: { make: pillar, range: [120, 5000] },
  pier: { make: pier, range: [200, 5000] },
};
