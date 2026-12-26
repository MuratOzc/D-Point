import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';

type Kin = Pick<ShellDef, 'id' | 'name' | 'type' | 'caliberMm' | 'massKg' | 'velocity' | 'drag' | 'pen' | 'tntKg'> & Partial<ShellDef>;
const round = (o: Kin): ShellDef => ({ ricochet: [50, 62, 72], tracer: true, tracerColor: 0xffb060, ...o });
const store = (o: Kin): ShellDef => ({ ricochet: [70, 80, 88], tracer: false, ...o });

export const M2_API = round({ id: 'm8_api', name: '.50 M8 API', type: 'MG', caliberMm: 12.7, massKg: 0.042, velocity: 890, drag: 6e-4, pen: [[10, 27], [100, 25], [300, 20], [500, 15], [1000, 8]], tntKg: 0.001, tracerColor: 0xffa050 });
export const MK108_M = round({ id: 'mk108_m', name: '30 mm Minengeschoss', type: 'HE', caliberMm: 30, massKg: 0.33, velocity: 505, drag: 9.5e-4, pen: [[10, 6]], tntKg: 0.13, tracerColor: 0xffd890 });
export const MG131_AP = round({ id: 'mg131_ap', name: '13 mm Pzgr L’spur', type: 'MG', caliberMm: 13, massKg: 0.038, velocity: 710, drag: 7.5e-4, pen: [[10, 17], [300, 11], [600, 7], [1000, 4]], tntKg: 0.001 });
export const SHVAK_API = round({ id: 'shvak_api', name: '20 mm BZ/OZ', type: 'SAP', caliberMm: 20, massKg: 0.096, velocity: 790, drag: 6.8e-4, pen: [[10, 25], [100, 23], [300, 18], [500, 14], [1000, 8]], tntKg: 0.005, tracerColor: 0xff7048 });
export const VYA_API = round({ id: 'vya_bzt', name: '23 mm BZT', type: 'SAP', caliberMm: 23, massKg: 0.198, velocity: 905, drag: 4.6e-4, pen: [[10, 34], [200, 29], [400, 25], [700, 19], [1000, 14]], tntKg: 0.007, tracerColor: 0xff7048 });
export const SHKAS_B32 = round({ id: 'shkas_b32', name: '7.62 mm B-32', type: 'MG', caliberMm: 7.62, massKg: 0.01, velocity: 825, drag: 1.05e-3, pen: [[10, 12], [200, 8], [500, 4]], tntKg: 0, tracerColor: 0x9cff8a });
export const UB_B32 = round({ id: 'ub_b32', name: '12.7 mm B-32', type: 'MG', caliberMm: 12.7, massKg: 0.048, velocity: 850, drag: 6e-4, pen: [[10, 28], [300, 23], [500, 20], [1000, 11]], tntKg: 0.001, tracerColor: 0xff7048 });
export const PGU28 = round({ id: 'pgu28', name: '20 mm PGU-28 SAPHEI', type: 'SAP', caliberMm: 20, massKg: 0.102, velocity: 1050, drag: 5.4e-4, pen: [[10, 26], [500, 17], [1000, 10], [1500, 6]], tntKg: 0.012, tracerColor: 0xff8a55 });
export const OFZ30 = round({ id: 'ofz30', name: '30 mm OFZ/BR', type: 'SAP', caliberMm: 30, massKg: 0.39, velocity: 880, drag: 4.2e-4, pen: [[10, 32], [500, 24], [1000, 16], [1500, 11]], tntKg: 0.049, tracerColor: 0xff7048 });
export const PGU14 = round({ id: 'pgu14', name: '30 mm PGU-14 API', type: 'APCR', caliberMm: 30, massKg: 0.395, velocity: 1010, drag: 2.7e-4, pen: [[10, 84], [300, 76], [600, 69], [800, 64], [1000, 59], [1220, 55], [2000, 38]], tntKg: 0.004, tracerColor: 0xffc070 });
export const OFZ30_2 = round({ id: 'bt30', name: '30 mm BR-30 / OFZ', type: 'SAP', caliberMm: 30, massKg: 0.4, velocity: 870, drag: 4.2e-4, pen: [[10, 38], [500, 28], [1000, 19], [1500, 13]], tntKg: 0.045, tracerColor: 0xff7048 });
export const M789 = round({ id: 'm789', name: '30 mm M789 HEDP', type: 'HEAT', caliberMm: 30, massKg: 0.236, velocity: 805, drag: 6.2e-4, pen: [[0, 50]], tntKg: 0.03, ricochet: [65, 74, 82], tracerColor: 0xffc070 });

const bomb = (id: string, name: string, caliberMm: number, massKg: number, drag: number, tntKg: number, pen = 40): ShellDef =>
  store({ id, name, type: 'BOMB', caliberMm, massKg, velocity: 3, drag, pen: [[0, pen]], tntKg });
export const AN_M64 = bomb('an_m64', '500 lb AN-M64', 358, 227, 5.5e-5, 121, 55);
export const SC250 = bomb('sc250', 'SC 250', 368, 249, 5.2e-5, 125, 55);
export const FAB100 = bomb('fab100', 'FAB-100', 267, 100, 8.4e-5, 46, 38);
export const MK82 = bomb('mk82', 'Mk 82', 273, 227, 2.1e-5, 118, 60);
export const MK84 = bomb('mk84', 'Mk 84', 457, 925, 1.6e-5, 580, 110);
export const FAB250 = bomb('fab250', 'FAB-250 M-62', 300, 227, 2.6e-5, 124, 60);
export const FAB500 = bomb('fab500', 'FAB-500 M-62', 400, 497, 2.3e-5, 260, 75);
export const FAB1500 = bomb('fab1500', 'FAB-1500 M-54', 580, 1550, 1.8e-5, 675, 120);
export const PTAB = store({ id: 'ptab', name: 'PTAB-2.5-1.5', type: 'HEAT', caliberMm: 67, massKg: 1.5, velocity: 2, drag: 6.5e-4, pen: [[0, 65]], tntKg: 0.62, ricochet: [72, 80, 86] });

const rocket = (o: Omit<Kin, 'type'>, accel: number, burnS: number, topSpeed: number): ShellDef => store({ ...o, type: 'ROCKET', motor: { accel, burnS, topSpeed } });
export const HVAR = rocket({ id: 'hvar', name: '5 in HVAR', caliberMm: 127, massKg: 61, velocity: 12, drag: 1.5e-4, pen: [[0, 50]], tntKg: 3.9 }, 430, 0.95, 620);
export const RS132 = rocket({ id: 'rs132', name: 'RS-132', caliberMm: 132, massKg: 23, velocity: 10, drag: 3.4e-4, pen: [[0, 35]], tntKg: 1.9 }, 480, 0.72, 480);
export const HYDRA = rocket({ id: 'hydra70', name: 'Hydra 70 M151', caliberMm: 70, massKg: 10.4, velocity: 30, drag: 2.6e-4, pen: [[0, 25]], tntKg: 1.4 }, 620, 1.05, 980);
export const S8KO = rocket({ id: 's8ko', name: 'S-8KO', caliberMm: 80, massKg: 11.3, velocity: 35, drag: 2.9e-4, pen: [[0, 400]], tntKg: 1.3 }, 820, 0.69, 860);

const aam = (id: string, name: string, caliberMm: number, massKg: number, tntKg: number, motor: NonNullable<ShellDef['motor']>, g: Omit<NonNullable<ShellDef['guidance']>, 'kind'>, proximityM: number): ShellDef =>
  store({ id, name, type: 'IRAAM', caliberMm, massKg, velocity: 30, drag: 1.7e-4, pen: [[0, 20]], tntKg, motor, guidance: { kind: 'ir', ...g }, proximityM });
export const AIM9M = aam('aim9m', 'AIM-9M Sidewinder', 127, 86, 4.7, { accel: 165, burnS: 5.2, topSpeed: 880 }, { turnDegS: 42, maxG: 35, seekerDeg: 14, rangeM: 7500, lifeS: 24 }, 8);
export const R73 = aam('r73', 'R-73', 170, 105, 5.2, { accel: 170, burnS: 5, topSpeed: 860 }, { turnDegS: 60, maxG: 40, seekerDeg: 30, rangeM: 7000, lifeS: 22 }, 7);
export const R60M = aam('r60m', 'R-60M', 120, 44, 1.6, { accel: 210, burnS: 3.2, topSpeed: 760 }, { turnDegS: 48, maxG: 30, seekerDeg: 12, rangeM: 4500, lifeS: 18 }, 5);
const agm = (id: string, name: string, caliberMm: number, massKg: number, tntKg: number, pen: number, motor: NonNullable<ShellDef['motor']>, g: Omit<NonNullable<ShellDef['guidance']>, 'kind'>): ShellDef =>
  store({ id, name, type: 'ATGM', caliberMm, massKg, velocity: 12, drag: 6e-5, pen: [[0, pen]], tntKg, motor, guidance: { kind: 'laser', ...g }, ricochet: [80, 86, 89] });
export const AGM65E = agm('agm65e', 'AGM-65E Maverick', 305, 293, 48, 620, { accel: 95, burnS: 3.5, topSpeed: 420 }, { turnDegS: 18, maxG: 14, rangeM: 6500, lifeS: 28 });
export const KH25ML = agm('kh25ml', 'Kh-25ML', 275, 299, 42, 560, { accel: 130, burnS: 3.8, topSpeed: 680 }, { turnDegS: 16, maxG: 14, rangeM: 6500, lifeS: 22 });
export const AGM114K: ShellDef = { ...agm('agm114k', 'AGM-114K Hellfire', 178, 45.4, 9, 900, { accel: 175, burnS: 2.8, topSpeed: 450 }, { turnDegS: 22, maxG: 13, rangeM: 6000, lifeS: 24 }), tandem: true };
export const VIKHR: ShellDef = { ...AGM114K, id: 'vikhr', name: '9K121 Vikhr', caliberMm: 130, massKg: 45 };

export const NUKE_WW2 = store({ id: 'mk1', name: 'Mark I atomic bomb', type: 'NUKE', caliberMm: 711, massKg: 4400, velocity: 2, drag: 1.9e-5, pen: [[0, 100]], tntKg: 15e6 });
export const NUKE_MODERN = store({ id: 'b61', name: 'B61 strategic bomb', type: 'NUKE', caliberMm: 340, massKg: 325, velocity: 2, drag: 3.1e-5, pen: [[0, 100]], tntKg: 15e6 });
export const NUKE_RU: ShellDef = { ...NUKE_MODERN, id: 'nuke_ru', name: 'Thermonuclear bomb' };

export const guns = (id: string, name: string, kind: 'autocannon' | 'mg', muzzles: V3[], shell: ShellDef, count: number, rpm: number, dispersionMrad: number): WeaponDef =>
  ({ id, name, kind, mount: 'fixed', muzzles, ammo: [{ shell, count }], reloadS: 0, rpm, dispersionMrad });
export const drop = (id: string, name: string, kind: 'bombs' | 'rockets' | 'aam' | 'atgm' | 'nuke', muzzles: V3[], shell: ShellDef, count: number, o: { reloadS: number; salvo?: number; salvos?: readonly number[]; salvoGapS?: number; mrad?: number }): WeaponDef =>
  ({ id, name, kind, mount: 'pylon', muzzles, ammo: [{ shell, count }], reloadS: o.reloadS, salvo: o.salvo, salvos: o.salvos, salvoGapS: o.salvoGapS, dispersionMrad: o.mrad ?? 1 });
export const lr = (...pts: V3[]): V3[] => pts.flatMap((p): V3[] => [p, [-p[0], p[1], p[2]]]);
