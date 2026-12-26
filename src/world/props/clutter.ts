export type ClutterKind =
  | 'cart' | 'car' | 'lorry' | 'tractor' | 'implement' | 'wagon' | 'shovel' | 'conveyor' | 'hulk' | 'fieldgun'
  | 'sandbags' | 'barrel' | 'barricade' | 'tent' | 'teeth'
  | 'sign' | 'lamp' | 'bench' | 'well' | 'trough' | 'stall' | 'grave' | 'shrine'
  | 'woodpile' | 'haystack' | 'gate' | 'pylon' | 'boat' | 'spoil'
  | 'ammo' | 'fuel' | 'kitchen' | 'radio' | 'mgnest' | 'wire' | 'trench' | 'camonet' | 'clods' | 'fieldsign';
export interface ClutterInfo {
  half: readonly [number, number, number];
  crushT: number;
  hp: number;
  variants: number;
  solid: boolean;
}
const row = (hx: number, hy: number, hz: number, crushT: number, hp: number, variants: number, solid = true): ClutterInfo => ({ half: [hx, hy, hz], crushT, hp, variants, solid });

export const CLUTTER: Record<ClutterKind, ClutterInfo> = {
  cart: row(2.0, 0.85, 0.95, 5, 0.3, 3),
  car: row(2.05, 0.8, 0.84, 9, 0.5, 6),
  lorry: row(3.2, 1.35, 1.12, 24, 0.9, 4),
  tractor: row(1.65, 0.95, 0.95, 14, 0.7, 2),
  implement: row(1.3, 0.5, 1.0, 5, 0.3, 4, false),
  wagon: row(4.2, 1.75, 1.4, Infinity, 4, 3),
  shovel: row(3.6, 2.4, 1.8, Infinity, 5, 1),
  conveyor: row(8, 2.9, 0.8, 30, 1.2, 1),
  hulk: row(3.1, 1.25, 1.5, Infinity, Infinity, 3),
  fieldgun: row(2.3, 0.75, 0.95, 10, 0.6, 2),
  sandbags: row(1.6, 0.5, 0.42, 16, 0.6, 3),
  barrel: row(0.3, 0.45, 0.3, 2, 0.15, 4),
  barricade: row(2.4, 0.75, 0.9, 20, 0.7, 2),
  tent: row(2.6, 1.15, 2.1, 3, 0.2, 2, false),
  teeth: row(2.2, 0.5, 0.6, Infinity, 9, 1),
  sign: row(0.6, 1.25, 0.08, 2, 0.1, 3, false),
  lamp: row(0.14, 2.5, 0.14, 7, 0.3, 2, false),
  bench: row(0.9, 0.42, 0.3, 2, 0.1, 1, false),
  well: row(0.95, 1.25, 0.95, 28, 0.9, 1),
  trough: row(1.1, 0.35, 0.42, 26, 0.6, 1),
  stall: row(1.5, 1.3, 1.1, 4, 0.2, 3, false),
  grave: row(0.42, 0.55, 0.12, 6, 0.2, 4, false),
  shrine: row(0.45, 1.3, 0.45, 12, 0.4, 2),
  woodpile: row(1.7, 0.75, 0.55, 14, 0.6, 2),
  haystack: row(2.2, 1.7, 2.2, 13, 0.9, 1),
  gate: row(1.8, 0.62, 0.08, 3, 0.1, 1, false),
  pylon: row(1.5, 11, 1.5, 45, 2.5, 1, false),
  boat: row(2.3, 0.42, 0.75, 4, 0.25, 2, false),
  spoil: row(3.2, 1.1, 2.6, Infinity, Infinity, 3),
  ammo: row(1.05, 0.42, 0.6, 4, 0.15, 2),
  fuel: row(1, 0.46, 0.6, 4, 0.15, 2),
  kitchen: row(1.35, 0.95, 0.55, 8, 0.35, 1),
  radio: row(0.75, 0.55, 0.5, 3, 0.12, 1, false),
  mgnest: row(1.6, 0.42, 1.15, 16, 0.6, 1),
  wire: row(2, 0.53, 0.58, 3, 0.25, 1, false),
  trench: row(2, 0.52, 0.85, 18, 0.9, 2),
  camonet: row(4, 1.65, 3.3, 3, 0.2, 1, false),
  clods: row(1.7, 0.12, 1.7, 1, 0.1, 2, false),
  fieldsign: row(0.55, 0.85, 0.1, 2, 0.1, 1, false),
};
