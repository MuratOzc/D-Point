import type { ModuleType } from '../../core/types/armour.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import { getDef } from '../../content/index.ts';
import { CHANCE, THICKNESS } from '../xray/heat.ts';
import { css, INK } from '../xray/palette.ts';

export type HangarMode = 'showcase' | 'armor' | 'xray' | 'protection';
export type Measure = 'nominal' | 'effective';
export interface Threat { shell: ShellDef; dist: number; }
export interface HangarLegend { mode: HangarMode; title: string; unit: string; stops: { value: number; color: string; label: string }[]; note: string; }

const PART_KEY: { label: string; color: number; types: ModuleType[] }[] = [
  { label: 'Ammunition', color: INK.brass, types: ['ammo', 'autoloader', 'launcher'] },
  { label: 'Fuel', color: INK.fuel, types: ['fuel'] },
  { label: 'Engine and drive', color: INK.iron, types: ['engine', 'transmission', 'radiator'] },
  { label: 'Gun and laying gear', color: INK.steel, types: ['breech', 'barrel', 'traverse', 'elevation'] },
  { label: 'Sights', color: INK.lens, types: ['optics'] },
  { label: 'Electronics', color: INK.indigo, types: ['radio', 'radar'] },
  { label: 'Airframe and controls', color: INK.darkSteel, types: ['wing_l', 'wing_r', 'tail', 'controls', 'gear', 'rotor', 'tail_rotor'] },
];

export function legendOf(mode: HangarMode, id: VehicleId | null, measure: Measure, threat: Threat | null): HangarLegend | null {
  if (mode === 'armor') return { mode, title: measure === 'nominal' ? 'Plate thickness' : 'Thickness along the view', unit: 'mm', stops: THICKNESS.map((s) => ({ value: s.value, color: css(s.color), label: `${s.value}` })), note: measure === 'nominal' ? 'As built, before slope.' : 'Slope and material included.' };
  if (mode === 'protection') {
    return { mode, title: 'Chance to penetrate', unit: '%', stops: CHANCE.map((s) => ({ value: s.value * 100, color: css(s.color), label: `${Math.round(s.value * 100)}` })), note: threat ? `${threat.shell.name} at ${Math.round(threat.dist)} m, fired from where you are looking.` : '' };
  }
  if (mode === 'xray') {
    const has = new Set(id ? getDef(id).modules.map((m) => m.type) : []);
    return { mode, title: 'Inside the vehicle', unit: '', stops: [{ value: 0, color: css(INK.linen), label: 'Crew' }, ...PART_KEY.filter((k) => k.types.some((t) => has.has(t))).map((k, i) => ({ value: i + 1, color: css(k.color), label: k.label }))], note: 'Point at a part for its name.' };
  }
  return null;
}
