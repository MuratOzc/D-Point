import type { ShellDef } from '../../../core/types/weapons.ts';
import { MG131_AP, NUKE_WW2, SC250 } from '../../air/stores.ts';

export const MG151_20: ShellDef = { ...MG131_AP, id: 'mg151_20', name: '20 mm Brandsprenggranate', type: 'SAP', caliberMm: 20, massKg: 0.115, velocity: 725, drag: 7e-4, pen: [[10, 24], [300, 16], [600, 11], [1000, 7]], tntKg: 0.012, tracerColor: 0xffd890 };
export const MK103_HK: ShellDef = { ...MG131_AP, id: 'mk103_hk', name: '30 mm Hartkernmunition', type: 'APCR', caliberMm: 30, massKg: 0.355, velocity: 940, drag: 5.2e-4, pen: [[10, 98], [100, 94], [300, 85], [600, 70], [1000, 53]], tntKg: 0, tracerColor: 0xffc070 };
export const SC50: ShellDef = { ...SC250, id: 'sc50', name: 'SC 50', caliberMm: 200, massKg: 50, drag: 9.5e-5, pen: [[0, 30]], tntKg: 25 };
export const SC500: ShellDef = { ...SC250, id: 'sc500', name: 'SC 500', caliberMm: 470, massKg: 500, drag: 4.3e-5, pen: [[0, 70]], tntKg: 220 };
export const NUKE_DE: ShellDef = { ...NUKE_WW2, id: 'uran', name: 'Uranium bomb' };
export const MG81_SMK: ShellDef = { ...MG131_AP, id: 'mg81_smk', name: '7.92 mm SmK L’spur', caliberMm: 7.92, massKg: 0.0101, velocity: 785, drag: 1.05e-3, pen: [[10, 11], [200, 7], [500, 4]], tntKg: 0 };
