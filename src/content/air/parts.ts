import type { CrewDef, ModuleDef, ModuleType } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { PlateSpec } from '../blueprint.ts';

export const crew = (role: CrewDef['role'], name: string, center: V3, size: V3 = [0.5, 0.95, 0.6]): CrewDef =>
  ({ id: name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '_'), role, name, group: 'hull', center, size });
export const mod = (id: string, type: ModuleType, name: string, center: V3, size: V3, hp: number, extra: Partial<ModuleDef> = {}): ModuleDef =>
  ({ id, type, name, group: 'hull', center, size, hp, ...extra });
export const mods = (id: string, type: ModuleType, name: string, c: V3, size: V3, hp: number, extra: Partial<ModuleDef> = {}): ModuleDef[] => [
  mod(`${id}_l`, type, `Left ${name}`, c, size, hp, extra),
  mod(`${id}_r`, type, `Right ${name}`, [-c[0], c[1], c[2]], size, hp, extra),
];
export const wings = (c: V3, size: V3, hp: number): ModuleDef[] => [
  mod('wing_l', 'wing_l', 'Left wing', c, size, hp),
  mod('wing_r', 'wing_r', 'Right wing', [-c[0], c[1], c[2]], size, hp),
];
export const armour = (name: string, mm: number, extra: Partial<PlateSpec> = {}): PlateSpec => ({ name, mm, mat: 'rha', hidden: true, ...extra });
export const armourGlass = (name: string, mm: number): PlateSpec => ({ name, mm, mat: 'glass', ke: 0.35, ce: 0.3, hidden: true });
