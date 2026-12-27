import { BLOC, BLOCS } from '../../content/blocs.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';

export const landOf = (d: VehicleDef): number => (BLOC[BLOCS[d.era][0]].nations.includes(d.nation) ? 0 : 1);
export const byPrice = (list: readonly VehicleDef[]): VehicleDef[] => [...list].sort((a, b) => a.cost - b.cost || a.short.localeCompare(b.short));
