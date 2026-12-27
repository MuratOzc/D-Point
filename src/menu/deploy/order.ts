import type { VehicleClass } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { BLOC, BLOCS } from '../../content/blocs.ts';
import { isSled } from '../../content/index.ts';

const WEIGHT: readonly VehicleClass[] = ['light', 'ifv', 'medium', 'td', 'mbt', 'heavy', 'spaa', 'fighter', 'attacker', 'helicopter', 'bomber'];
export const landOf = (d: VehicleDef): number => (BLOC[BLOCS[d.era][0]].nations.includes(d.nation) ? 0 : 1);
export const inOrder = (list: VehicleDef[], mixed: boolean): VehicleDef[] => {
  const rank = (d: VehicleDef) => (mixed ? landOf(d) * 1000 : 0) + (isSled(d) ? 100 : WEIGHT.indexOf(d.cls) * 2);
  return [...list].sort((a, b) => Number(a.kind === 'air') - Number(b.kind === 'air') || rank(a) - rank(b) || a.cost - b.cost);
};
export const byPrice = (list: readonly VehicleDef[]): VehicleDef[] => [...list].sort((a, b) => a.cost - b.cost || a.short.localeCompare(b.short));
