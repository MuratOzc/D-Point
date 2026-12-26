import type { CellKind } from '../types.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { CellMat, CellPart, CoverId, DoorId, WallId, WindowId } from './types.ts';

export interface MatInfo {
  kind: CellKind;
  surface: SurfaceKind;
  hp: number;
  crushT: number;
  density: number;
  resist: number;
  burns: boolean;
}
export const MATS: Record<CellMat, MatInfo> = {
  stone: { kind: 'stone_cell', surface: 'concrete', hp: 0.9, crushT: 30, density: 2200, resist: 95, burns: false },
  brick: { kind: 'brick_cell', surface: 'brick', hp: 0.6, crushT: 20, density: 1800, resist: 62, burns: false },
  plaster: { kind: 'plaster_cell', surface: 'concrete', hp: 0.7, crushT: 24, density: 2000, resist: 80, burns: false },
  adobe: { kind: 'adobe_cell', surface: 'dirt', hp: 0.4, crushT: 14, density: 1600, resist: 38, burns: false },
  timber: { kind: 'timber_cell', surface: 'wood', hp: 0.25, crushT: 7, density: 600, resist: 14, burns: true },
  tile: { kind: 'tile_cell', surface: 'brick', hp: 0.12, crushT: 4, density: 900, resist: 20, burns: true },
  sheet: { kind: 'sheet_cell', surface: 'metal', hp: 0.1, crushT: 5, density: 500, resist: 30, burns: false },
  concrete: { kind: 'concrete_cell', surface: 'concrete', hp: 2.5, crushT: 38, density: 2400, resist: 170, burns: false },
  glass: { kind: 'glass_cell', surface: 'glass', hp: 0.0004, crushT: 0.2, density: 300, resist: 0, burns: false },
};
export const MAT_OF_KIND = Object.fromEntries((Object.keys(MATS) as CellMat[]).map((m) => [MATS[m].kind, m])) as Record<CellKind, CellMat>;

export const WALLS: Record<WallId, { mat: CellMat; thick: number }> = {
  plaster: { mat: 'plaster', thick: 0.42 }, plaster_worn: { mat: 'plaster', thick: 0.42 }, plaster_moss: { mat: 'plaster', thick: 0.42 }, stucco: { mat: 'plaster', thick: 0.42 }, limewash: { mat: 'plaster', thick: 0.42 },
  stone: { mat: 'stone', thick: 0.5 }, ashlar: { mat: 'stone', thick: 0.55 }, fieldstone: { mat: 'stone', thick: 0.55 }, brick: { mat: 'brick', thick: 0.38 }, brick_dark: { mat: 'brick', thick: 0.38 },
  mud: { mat: 'plaster', thick: 0.42 }, mud_worn: { mat: 'plaster', thick: 0.42 }, adobe: { mat: 'adobe', thick: 0.5 }, planks: { mat: 'timber', thick: 0.16 }, log: { mat: 'timber', thick: 0.24 }, halftimber: { mat: 'timber', thick: 0.24 },
  sheet: { mat: 'sheet', thick: 0.14 }, sheet_rust: { mat: 'sheet', thick: 0.14 }, concrete: { mat: 'concrete', thick: 0.3 }, tiles: { mat: 'brick', thick: 0.32 },
};
export const COVERS: Record<CoverId, { mat: CellMat; thick: number; pitch: number }> = {
  tile: { mat: 'tile', thick: 0.13, pitch: 42 }, tile_dark: { mat: 'tile', thick: 0.13, pitch: 44 }, slate: { mat: 'tile', thick: 0.1, pitch: 48 }, thatch: { mat: 'timber', thick: 0.32, pitch: 48 }, shingle: { mat: 'timber', thick: 0.12, pitch: 45 },
  sheet: { mat: 'sheet', thick: 0.06, pitch: 20 }, sheet_rust: { mat: 'sheet', thick: 0.06, pitch: 20 }, zinc: { mat: 'sheet', thick: 0.06, pitch: 12 }, felt: { mat: 'timber', thick: 0.12, pitch: 12 },
  adobe: { mat: 'adobe', thick: 0.3, pitch: 5 }, concrete: { mat: 'concrete', thick: 0.24, pitch: 5 }, plaster: { mat: 'plaster', thick: 0.24, pitch: 30 }, glass: { mat: 'glass', thick: 0.05, pitch: 25 },
};
export const WINDOWS: Record<WindowId, readonly [w: number, h: number, sill: number]> = {
  casement: [1.0, 1.4, 0.92], tall: [1.1, 1.95, 0.55], small: [0.75, 0.8, 1.3], arch: [1.1, 1.8, 0.8], strip: [2.6, 1.7, 1.1], shop: [2.3, 2.2, 0.45], slit: [0.3, 0.9, 1.1], lancet: [0.95, 3.4, 1.7], louvre: [1.0, 1.8, 0.9], screen: [0.6, 0.64, 1.7],
  open: [2, 2.3, 0], openarch: [2, 2.6, 0], none: [0, 0, 0],
};
export const DOORS: Record<DoorId, { w: number; h: number; leaves: number; mat: CellMat | null }> = {
  door: { w: 1.06, h: 2.15, leaves: 1, mat: 'timber' }, double: { w: 1.7, h: 2.45, leaves: 2, mat: 'timber' }, gate: { w: 3.4, h: 3.3, leaves: 2, mat: 'timber' }, roller: { w: 3.8, h: 3.7, leaves: 1, mat: 'sheet' },
  hangar: { w: 14, h: 5.4, leaves: 4, mat: 'sheet' }, portal: { w: 1.9, h: 3.1, leaves: 2, mat: 'timber' }, passage: { w: 3.8, h: 3.4, leaves: 0, mat: null }, archway: { w: 4.2, h: 4.2, leaves: 0, mat: null },
};
export const LIGHT: Partial<Record<CellPart, number>> = { window: 0.03, door: 0.04 };
const HOLES = new Set<string>(['open', 'openarch', 'passage', 'archway']);
export const isHole = (k: WindowId | DoorId): boolean => HOLES.has(k);
