import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';

const NATO = 0xff5a36, RUS = 0x86ff6a;
const LONG_ROD: ShellDef['ricochet'] = [78, 82, 86];
const rod = (id: string, name: string, caliberMm: number, massKg: number, velocity: number, pen: [number, number, number, number], tracerColor = NATO): ShellDef => ({
  id, name, type: 'APFSDS', caliberMm, massKg, velocity, drag: 0.000034,
  pen: [[10, pen[0]], [1000, pen[1]], [2000, pen[2]], [3500, pen[3]]], tntKg: 0, ricochet: LONG_ROD, tracer: true, tracerColor,
});
const heat = (id: string, name: string, caliberMm: number, massKg: number, velocity: number, pen: number, tntKg: number, tracerColor = NATO): ShellDef => ({
  id, name, type: 'HEAT', caliberMm, massKg, velocity, drag: 0.00016, pen: [[0, pen]], tntKg, ricochet: [72, 77, 82], tracer: true, tracerColor,
});
const he = (id: string, name: string, caliberMm: number, massKg: number, velocity: number, pen: number, tntKg: number, tracerColor = NATO): ShellDef => ({
  id, name, type: 'HE', caliberMm, massKg, velocity, drag: 0.00014, pen: [[0, pen]], tntKg, ricochet: [76, 80, 84], tracer: true, tracerColor,
});
const hesh = (id: string, name: string, caliberMm: number, massKg: number, velocity: number, pen: number, tntKg: number): ShellDef => ({
  id, name, type: 'HESH', caliberMm, massKg, velocity, drag: 0.00018, pen: [[0, pen]], tntKg, ricochet: [73, 78, 82], tracer: true, tracerColor: NATO,
});

export const SHELLS = {
  m829: rod('m829a2', 'M829A2 APFSDS', 120, 4.6, 1680, [690, 662, 632, 588]),
  m830: { ...heat('m830a1', 'M830A1 MPAT', 120, 11.4, 1410, 480, 2.2), drag: 0.0001 },
  dm53: rod('dm53', 'DM53 APFSDS', 120, 5, 1720, [700, 674, 646, 600]),
  dm12: heat('dm12', 'DM12 HEAT-MP', 120, 13.5, 1140, 600, 2.4),
  dm11: he('dm11', 'DM11 HE', 120, 12.5, 1100, 38, 2.7),
  bm60: rod('3bm60', '3BM60 APFSDS', 125, 5, 1660, [620, 594, 566, 522], RUS),
  bm42: rod('3bm42', '3BM42 APFSDS', 125, 4.85, 1700, [510, 484, 456, 412], RUS),
  bk29: heat('3bk29', '3BK29 HEAT-FS', 125, 18.4, 915, 680, 2.6, RUS),
  of26: he('3of26', '3OF26 HE-FRAG', 125, 23, 850, 45, 5.2, RUS),
  l27: rod('l27a1', 'L27A1 APFSDS', 120, 4.9, 1550, [605, 580, 553, 510]),
  l31: hesh('l31', 'L31 HESH', 120, 17.1, 670, 155, 6),
  dm33: rod('105_apfsds', '105 mm APFSDS', 105, 3.8, 1500, [470, 446, 420, 380]),
  m456: heat('m456', 'M456 HEAT-MP', 105, 10.2, 1174, 400, 1.3),
  m393: hesh('m393', 'M393 HESH', 105, 11.3, 732, 125, 3.4),
  ap30: {
    id: '3ubr8', name: '3UBR8 APDS', type: 'APDS', caliberMm: 30, massKg: 0.304, velocity: 1120, drag: 0.00016,
    pen: [[10, 74], [500, 66], [1000, 57], [1500, 48], [2500, 34]], tntKg: 0, ricochet: [70, 75, 80], tracer: true, tracerColor: RUS,
  },
  he30: {
    id: '3uof8', name: '3UOF8 HE-I', type: 'HE', caliberMm: 30, massKg: 0.39, velocity: 960, drag: 0.00044,
    pen: [[0, 5]], tntKg: 0.06, ricochet: [74, 79, 84], tracer: true, tracerColor: RUS,
  },
  kornet: {
    id: '9m133', name: '9M133-1 Tandem HEAT', type: 'ATGM', caliberMm: 152, massKg: 26, velocity: 70, drag: 0.00006,
    pen: [[0, 1150]], tntKg: 5.8, tandem: true, ricochet: [80, 85, 89], tracer: true, tracerColor: 0xffd9a0,
    motor: { accel: 95, burnS: 24, topSpeed: 285 },
    guidance: { kind: 'laser', turnDegS: 18, maxG: 11, rangeM: 5500, lifeS: 24 },
  },
  tow2a: {
    id: 'bgm71e', name: 'TOW 2A Tandem HEAT', type: 'ATGM', caliberMm: 152, massKg: 22.6, velocity: 67, drag: 0.00006,
    pen: [[0, 900]], tntKg: 4.2, tandem: true, ricochet: [80, 85, 89], tracer: true, tracerColor: 0xffd9a0,
    motor: { accel: 130, burnS: 18, topSpeed: 278 },
    guidance: { kind: 'laser', turnDegS: 18, maxG: 11, rangeM: 3750, lifeS: 18 },
  },
  vt35: {
    id: '35_hevt', name: '35 mm HE-VT', type: 'HEVT', caliberMm: 35, massKg: 0.55, velocity: 1175, drag: 0.00027,
    pen: [[0, 8]], tntKg: 0.11, ricochet: [74, 79, 84], tracer: true, tracerColor: NATO, proximityM: 1.5,
  },
  fapds35: {
    id: '35_fapds', name: '35 mm FAPDS', type: 'APDS', caliberMm: 35, massKg: 0.375, velocity: 1440, drag: 0.00011,
    pen: [[10, 92], [500, 82], [1000, 72], [2000, 53], [3000, 38]], tntKg: 0, ricochet: [70, 75, 80], tracer: true, tracerColor: NATO,
  },
  stinger: {
    id: 'fim92', name: 'FIM-92 IR SAM', type: 'IRAAM', caliberMm: 70, massKg: 10.1, velocity: 40, drag: 0.00012,
    pen: [[0, 15]], tntKg: 1.4, ricochet: [85, 88, 90], tracer: true, tracerColor: 0xfff0d0,
    motor: { accel: 260, burnS: 2.9, topSpeed: 740 },
    guidance: { kind: 'ir', turnDegS: 45, maxG: 22, seekerDeg: 45, rangeM: 4800, lifeS: 17 }, proximityM: 2,
  },
  mg762: {
    id: '762', name: '7.62 mm AP', type: 'MG', caliberMm: 7.62, massKg: 0.0097, velocity: 850, drag: 0.00095,
    pen: [[10, 12], [300, 8], [800, 4]], tntKg: 0, ricochet: [55, 65, 75], tracer: true, tracerColor: NATO,
  },
  mg127: {
    id: '127', name: '12.7 mm API', type: 'MG', caliberMm: 12.7, massKg: 0.044, velocity: 890, drag: 0.00055,
    pen: [[10, 27], [200, 25], [500, 19], [1000, 11], [1500, 7]], tntKg: 0, ricochet: [58, 67, 76], tracer: true, tracerColor: NATO,
  },
} satisfies Record<string, ShellDef>;
export const rusTracer = (s: ShellDef): ShellDef => ({ ...s, id: `${s.id}r`, tracerColor: RUS });

export const coax = (name: string, muzzle: V3, count: number, rpm = 750, shell: ShellDef = SHELLS.mg762): WeaponDef => ({
  id: 'coax', name, kind: 'mg', mount: 'coax', muzzles: [muzzle], ammo: [{ shell, count }], reloadS: 8, rpm, magazine: 200, dispersionMrad: 1.4,
});
export const roofMg = (name: string, muzzle: V3, count: number, shell: ShellDef = SHELLS.mg127): WeaponDef => ({
  id: 'roof_mg', name, kind: 'mg', mount: 'coax', muzzles: [muzzle], ammo: [{ shell, count }], reloadS: 9, rpm: 550, magazine: 100, dispersionMrad: 1.8,
});
