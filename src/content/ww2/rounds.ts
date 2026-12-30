import type { ShellDef, ShellType, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';

const drag = (mm: number, kg: number, cd: number) => (0.5 * 1.225 * cd * Math.PI * (mm / 2000) ** 2) / kg;
type Opt = Partial<Pick<ShellDef, 'fuseMm' | 'fuseDelayM' | 'ricochet' | 'tracer' | 'tracerColor'>> & { cd?: number };
const BANDS: Partial<Record<ShellType, [number, number, number]>> = { APHE: [48, 63, 71], AP: [47, 60, 65], APCR: [66, 70, 72], HE: [79, 80, 81], MG: [47, 60, 65] };
const CD: Partial<Record<ShellType, number>> = { APHE: 0.28, AP: 0.32, APCR: 0.36, HE: 0.3, MG: 0.34 };
function shell(id: string, name: string, type: ShellType, caliberMm: number, massKg: number, velocity: number, tntKg: number, pen: [number, number][], o: Opt = {}): ShellDef {
  const { cd, ...rest } = o;
  return { id, name, type, caliberMm, massKg, velocity, tntKg, pen, drag: drag(caliberMm, massKg, cd ?? CD[type] ?? 0.3), ricochet: BANDS[type] ?? [60, 70, 75], tracer: true, ...rest };
}
const RED = 0xff5a3c, GREEN = 0x9dff8a, WHITE = 0xfff0c8, YELLOW = 0xffc45a;

export const BR365: ShellDef = shell('br365a', 'BR-365A', 'APHE', 85, 9.2, 792, 0.164, [[10, 142], [100, 139], [250, 133], [500, 123], [750, 114], [1000, 105], [1500, 91], [2000, 81], [3000, 65]], { fuseMm: 14, fuseDelayM: 1.3, ricochet: [51, 64, 71], tracerColor: GREEN });
export const BR365P: ShellDef = shell('br365p', 'BR-365P', 'APCR', 85, 4.99, 1050, 0, [[10, 186], [100, 175], [250, 159], [500, 136], [750, 117], [1000, 100], [1500, 73], [2000, 54]], { cd: 0.5, tracerColor: GREEN });
export const O365K: ShellDef = shell('o365k', 'O-365K', 'HE', 85, 9.54, 793, 0.741, [[0, 21]], { tracerColor: GREEN });

export const BR412: ShellDef = shell('br412', 'BR-412', 'APHE', 100, 15.88, 895, 0.065, [[10, 209], [100, 205], [250, 198], [500, 186], [750, 175], [1000, 164], [1500, 146], [2000, 133], [3000, 112]], { fuseMm: 19, fuseDelayM: 1.3, ricochet: [51, 64, 71], tracerColor: GREEN });
export const O412: ShellDef = shell('o412', 'O-412', 'HE', 100, 15.6, 900, 1.46, [[0, 28]], { tracerColor: GREEN });

export const M62: ShellDef = shell('m62', 'M62', 'APHE', 76.2, 7, 792, 0.065, [[10, 128], [100, 125], [250, 121], [500, 116], [750, 111], [1000, 106], [1500, 97], [2000, 89], [3000, 74]], { fuseMm: 14, fuseDelayM: 1.2, tracerColor: RED });
export const M79: ShellDef = shell('m79', 'M79', 'AP', 76.2, 6.8, 792, 0, [[10, 159], [100, 154], [250, 145], [500, 131], [750, 119], [1000, 107], [1500, 88], [2000, 72], [3000, 48]], { cd: 0.42, tracerColor: RED });
export const M93: ShellDef = shell('m93', 'M93 HVAP', 'APCR', 76.2, 4.26, 1036, 0, [[10, 246], [100, 239], [250, 227], [500, 208], [750, 191], [1000, 175], [1500, 147], [2000, 124], [3000, 88]], { tracerColor: RED });
export const M42A1: ShellDef = shell('m42a1', 'M42A1', 'HE', 76.2, 5.84, 823, 0.39, [[0, 15]], { tracerColor: RED });

export const M61: ShellDef = shell('m61', 'M61', 'APHE', 75, 6.79, 619, 0.065, [[10, 90], [100, 88], [250, 85], [500, 81], [750, 77], [1000, 73], [1500, 65], [2000, 59], [3000, 47]], { fuseMm: 14, fuseDelayM: 1.2, tracerColor: RED });
export const M72: ShellDef = shell('m72', 'M72', 'AP', 75, 6.32, 619, 0, [[10, 112], [100, 109], [250, 102], [500, 92], [750, 84], [1000, 76], [1500, 63], [2000, 51], [3000, 35]], { cd: 0.42, tracerColor: RED });
export const M48_HE: ShellDef = shell('m48', 'M48', 'HE', 75, 6.66, 604, 0.667, [[0, 18]], { tracerColor: RED });

export const M82: ShellDef = shell('m82', 'M82', 'APHE', 90, 10.94, 853, 0.137, [[10, 180], [100, 178], [250, 174], [500, 168], [750, 162], [1000, 156], [1500, 144], [2000, 133], [3000, 112]], { fuseMm: 14, fuseDelayM: 1.2, tracerColor: RED });
export const T33: ShellDef = shell('t33', 'T33', 'AP', 90, 10.94, 853, 0, [[10, 190], [100, 187], [250, 181], [500, 172], [750, 163], [1000, 155], [1500, 140], [2000, 126], [3000, 103]], { tracerColor: RED });
export const M304: ShellDef = shell('m304', 'M304 HVAP', 'APCR', 90, 7.62, 1021, 0, [[10, 313], [100, 306], [250, 295], [500, 278], [750, 262], [1000, 246], [1500, 218], [2000, 193], [3000, 151]], { tracerColor: RED });
export const M71_HE: ShellDef = shell('m71', 'M71', 'HE', 90, 10.55, 823, 0.925, [[0, 22]], { tracerColor: RED });

export const M81A1: ShellDef = shell('m81a1', '40 mm M81A1', 'AP', 40, 0.89, 872, 0, [[10, 69], [100, 65], [250, 59], [500, 50], [750, 43], [1000, 36], [1500, 27], [2000, 21]], { cd: 0.36, tracerColor: RED });
export const MK2_40: ShellDef = shell('mk2_40', '40 mm Mk II HE', 'HE', 40, 0.9, 872, 0.067, [[0, 6]], { cd: 0.38, tracerColor: RED });

export const PZGR39_88: ShellDef = shell('pzgr39_88', 'PzGr. 39', 'APHE', 88, 10.2, 773, 0.095, [[10, 165], [100, 162], [250, 158], [500, 151], [750, 144], [1000, 138], [1500, 126], [2000, 116], [3000, 97]], { fuseMm: 17, fuseDelayM: 1.2, tracerColor: WHITE });
export const PZGR40_88: ShellDef = shell('pzgr40_88', 'PzGr. 40', 'APCR', 88, 7.3, 930, 0, [[10, 225], [100, 219], [250, 212], [500, 200], [750, 190], [1000, 179], [1500, 160], [2000, 143], [3000, 115]], { tracerColor: WHITE });
export const HL39_88: ShellDef = shell('hl39_88', 'Gr. 39 HL', 'HEAT', 88, 7.65, 600, 0.9, [[0, 110]], { ricochet: [62, 69, 73], tracerColor: WHITE });
export const SPRGR_88: ShellDef = shell('sprgr_88', 'Sprgr. L/4.5', 'HE', 88, 9.4, 820, 0.93, [[0, 22]], { tracerColor: WHITE });

export const PZGR39_43: ShellDef = shell('pzgr39_43', 'PzGr. 39/43', 'APHE', 88, 10.4, 1000, 0.095, [[10, 237], [100, 232], [250, 225], [500, 213], [750, 201], [1000, 190], [1500, 170], [2000, 152], [3000, 122]], { fuseMm: 17, fuseDelayM: 1.2, tracerColor: WHITE });
export const PZGR40_43: ShellDef = shell('pzgr40_43', 'PzGr. 40/43', 'APCR', 88, 7.3, 1130, 0, [[10, 311], [100, 304], [250, 293], [500, 274], [750, 257], [1000, 241], [1500, 211], [2000, 184], [3000, 142]], { tracerColor: WHITE });
export const SPRGR_43: ShellDef = shell('sprgr43_88', 'Sprgr. 43', 'HE', 88, 9.4, 750, 1, [[0, 23]], { tracerColor: WHITE });

export const PZGR39_42: ShellDef = shell('pzgr39_42', 'PzGr. 39/42', 'APHE', 75, 6.8, 935, 0.029, [[10, 191], [100, 185], [250, 179], [500, 168], [750, 158], [1000, 149], [1500, 132], [2000, 116], [3000, 91]], { fuseMm: 14, fuseDelayM: 1.1, tracerColor: WHITE });
export const PZGR40_42: ShellDef = shell('pzgr40_42', 'PzGr. 40/42', 'APCR', 75, 4.75, 1130, 0, [[10, 272], [100, 265], [250, 253], [500, 234], [750, 216], [1000, 199], [1500, 170], [2000, 145], [3000, 105]], { tracerColor: WHITE });
export const SPRGR_42: ShellDef = shell('sprgr42', 'Sprgr. 42', 'HE', 75, 5.74, 700, 0.65, [[0, 18]], { tracerColor: WHITE });

export const PZGR39_40: ShellDef = shell('pzgr39_40', 'PzGr. 39', 'APHE', 75, 6.8, 750, 0.029, [[10, 138], [100, 135], [250, 130], [500, 123], [750, 116], [1000, 109], [1500, 97], [2000, 86], [3000, 68]], { fuseMm: 14, fuseDelayM: 1.1, tracerColor: WHITE });
export const PZGR40_40: ShellDef = shell('pzgr40_40', 'PzGr. 40', 'APCR', 75, 4.1, 930, 0, [[10, 182], [100, 176], [250, 167], [500, 154], [750, 141], [1000, 130], [1500, 109], [2000, 92], [3000, 66]], { tracerColor: WHITE });
export const HL38_75: ShellDef = shell('hl38_75', 'Gr. 38 HL/C', 'HEAT', 75, 4.57, 450, 0.8, [[0, 115]], { ricochet: [62, 69, 73], tracerColor: WHITE });
export const SPRGR_34: ShellDef = shell('sprgr34', 'Sprgr. 34', 'HE', 75, 5.74, 550, 0.65, [[0, 18]], { tracerColor: WHITE });

export const IGR38: ShellDef = shell('igr38', 'I.Gr. 38', 'HE', 150, 38, 240, 8.3, [[0, 60]], { tracer: false });
export const IGR39_HL: ShellDef = shell('igr39_hl', 'I.Gr. 39 Hl/A', 'HEAT', 150, 25, 275, 4.2, [[0, 185]], { ricochet: [62, 69, 73], tracerColor: WHITE });

export const PB35: ShellDef = shell('pb35', 'PB-35 semi-AP', 'APHE', 152.4, 51.07, 436, 3.2, [[10, 112], [100, 110], [500, 104], [1000, 97], [1500, 90], [2000, 84], [3000, 74]], { fuseMm: 30, fuseDelayM: 2, tracer: false, ricochet: [55, 66, 73] });
export const G530: ShellDef = shell('g530', 'G-530 concrete-piercing', 'APHE', 152.4, 40, 508, 5.1, [[10, 88], [500, 81], [1000, 76], [1500, 72], [2000, 67], [3000, 59]], { fuseMm: 25, fuseDelayM: 2.4, tracer: false });
export const OF530: ShellDef = shell('of530', 'OF-530 high explosive', 'HE', 152.4, 40, 508, 6.86, [[0, 61]], { tracer: false });

export const PZGR_20: ShellDef = shell('pzgr_20', '2 cm PzGr.', 'APHE', 20, 0.148, 800, 0.0036, [[10, 34], [100, 31], [250, 27], [500, 21], [1000, 13], [2000, 6]], { fuseMm: 9, fuseDelayM: 0.6, cd: 0.36, tracerColor: YELLOW });
export const PZGR40_20: ShellDef = shell('pzgr40_20', '2 cm PzGr. 40', 'APCR', 20, 0.1, 1050, 0, [[10, 58], [100, 50], [250, 39], [500, 26], [1000, 13], [2000, 5]], { cd: 0.4, tracerColor: YELLOW });
export const SPRGR_20: ShellDef = shell('sprgr_20', '2 cm Brandsprgr.', 'HE', 20, 0.12, 900, 0.0098, [[0, 4]], { cd: 0.4, tracerColor: YELLOW });
export const MGR_20: ShellDef = shell('mgr_20', '2 cm mine shell', 'HE', 20, 0.109, 950, 0.037, [[0, 5]], { cd: 0.46, tracerColor: YELLOW });

const MG792: ShellDef = shell('mg792', '7.92 mm SmK', 'MG', 7.92, 0.0115, 785, 0, [[10, 10], [100, 9], [500, 5], [1000, 2]], { tracerColor: WHITE });
const MG762: ShellDef = shell('mg762', '7.62 mm B-32', 'MG', 7.62, 0.0104, 840, 0, [[10, 10], [100, 9], [500, 5], [1000, 2]], { tracerColor: GREEN });
const MG30: ShellDef = shell('mg30', '.30 cal M2 AP', 'MG', 7.62, 0.0107, 830, 0, [[10, 10], [100, 9], [500, 5], [1000, 2]], { tracerColor: RED });
const MG50: ShellDef = shell('mg50', '.50 cal M2 AP', 'MG', 12.7, 0.0459, 890, 0, [[10, 27], [200, 25], [500, 19], [1000, 11], [1500, 8]], { tracerColor: RED });

const mg = (id: string, name: string, shellDef: ShellDef, muzzle: V3, count: number, rpm: number, magazine: number, reloadS: number, disp = 1.6, mount: WeaponDef['mount'] = 'coax'): WeaponDef => ({
  id, name, kind: 'mg', mount, muzzles: [muzzle], ammo: [{ shell: shellDef, count }], reloadS, rpm, magazine, dispersionMrad: disp,
});
export const mg34 = (muzzle: V3, count: number, id = 'coax', name = 'MG 34 (coaxial)', mount: WeaponDef['mount'] = 'coax'): WeaponDef => mg(id, name, MG792, muzzle, count, 850, 150, 6, 1.6, mount);
export const dt = (muzzle: V3, count: number, id = 'coax', name = 'DT (coaxial)'): WeaponDef => mg(id, name, MG762, muzzle, count, 600, 63, 7);
export const m1919 = (muzzle: V3, count: number): WeaponDef => mg('coax', 'M1919A4 (coaxial)', MG30, muzzle, count, 500, 250, 8);
export const m2hb = (muzzle: V3, count: number, id = 'aamg', name = 'M2HB (roof mount)'): WeaponDef => mg(id, name, MG50, muzzle, count, 550, 100, 8, 1.2, 'roof');
export const cannon = (id: string, name: string, muzzle: number, ammo: WeaponDef['ammo'], reloadS: number, dispersionMrad: number): WeaponDef => ({
  id, name, kind: 'cannon', mount: 'gun', muzzles: [[0, 0, muzzle]], ammo, reloadS, dispersionMrad,
});
