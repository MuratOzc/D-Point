import type { AirDef } from '../../../core/types/vehicles.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { known, tag } from '../made/known.ts';

export interface Readings {
  s: VehicleState; def: AirDef; speed: number; alt: number; climb: number; heading: number; pitch: number; roll: number; turn: number; slip: number;
  rpm: number; power: number; boost: number; fuel: number; oil: number; heat: number; volts: number; gear: number; hour: number; mach: number;
}
export type Scale = readonly (readonly [value: number, deg: number])[];
export interface Face {
  title: string; unit?: string; scale?: Scale; major?: number; minor?: number; div?: number; label?: (v: number) => string;
  arcs?: readonly [from: number, to: number, color: string][]; art?: 'card' | 'turn' | 'lubber' | 'hsi'; ink?: string; ground?: string;
}
export interface Hand { of: (r: Readings) => number; scale?: Scale; wrap?: boolean; shape: 'long' | 'short' | 'tip' | 'bar' | 'red' | 'card' | 'slip' | 'half'; at?: [x: number, y: number]; k?: number; }
export interface Dial { face: Face; hands: readonly Hand[]; ball?: boolean; card?: Face; }

export function turnOf(scale: Scale, v: number): number {
  const n = scale.length - 1;
  if (v <= scale[0][0]) return scale[0][1];
  if (v >= scale[n][0]) return scale[n][1];
  let i = 0;
  while (scale[i + 1][0] < v) i++;
  const [a, da] = scale[i], [b, db] = scale[i + 1];
  return da + ((db - da) * (v - a)) / (b - a);
}
const lin = (a: number, b: number, da = -150, db = 150): Scale => [[a, da], [b, db]];
const DEG = 180 / Math.PI, FT = 3.28084, MPH = 2.23694, KT = 1.94384, GREEN = '#58a352', RED = '#d0402f';

const speedo = (title: string, unit: string, k: number, scale: Scale, major: number, minor: number, red: number, div = 1, wide?: Partial<Face>): Dial =>
  ({ face: { title, unit, scale, major, minor, div, arcs: [[red * 0.985, red * 1.015, RED]], ...wide }, hands: [{ of: (r) => r.speed * k, scale, shape: 'long' }] });
const ROSE: Face = { title: '', art: 'card' };
const compassCard = (title: string, ink?: string): Dial => ({ face: { title, art: 'lubber', ink }, card: { ...ROSE, ink }, hands: [{ of: (r) => -r.heading, wrap: true, shape: 'card' }] });
const horizon = (title = ''): Dial => ({ face: { title }, ball: true, hands: [] });
const turnBank = (title: string, marks: [string, string] = ['L', 'R']): Dial => ({ face: { title, art: 'turn', label: (v) => marks[v < 0 ? 0 : 1] }, hands: [{ of: (r) => r.turn * DEG, scale: [[-6, -40], [0, 0], [6, 40]], shape: 'long' }, { of: (r) => -r.slip * 24, shape: 'slip' }] });
const clock: Dial = {
  face: { title: '', scale: [[0, 0], [12, 360]], major: 1, minor: 0.2, label: (v) => (v === 0 ? '12' : v % 3 === 0 ? String(v) : '') },
  hands: [{ of: (r) => (r.hour % 12) * 30, wrap: true, shape: 'short' }, { of: (r) => (r.hour % 1) * 360, wrap: true, shape: 'long' }],
};
const heights = (title: string, unit: string, k: number, tip = true): Dial => ({
  face: { title, unit, scale: [[0, 0], [10, 360]], major: 1, minor: 0.2, label: (v) => (v === 10 ? '' : String(v)) },
  hands: [...(tip ? [{ of: (r: Readings) => r.alt * k * 0.0036, wrap: true, shape: 'tip' as const }] : []), { of: (r) => r.alt * k * 0.036, wrap: true, shape: 'short' }, { of: (r) => r.alt * k * 0.36, wrap: true, shape: 'long' }],
});
const vario = (title: string, unit: string, k: number, v: [number, number, number, number], div: number): Dial => {
  const s: Scale = [[-v[3], -260], [-v[2], -225], [-v[1], -180], [-v[0], -140], [0, -90], [v[0], -40], [v[1], 0], [v[2], 45], [v[3], 80]];
  return { face: { title, unit, scale: s, major: v[0], minor: v[0] / 2, div, label: (q) => (v.includes(Math.abs(q)) || q === 0 ? String(Math.abs(q) / div) : '') }, hands: [{ of: (r) => r.climb * k, scale: s, shape: 'long' }] };
};
const simple = (title: string, unit: string, of: (r: Readings) => number, lo: number, hi: number, major: number, minor: number, arcs: Face['arcs'] = [], div = 1, from = -140, to = 140): Dial => {
  const scale = lin(lo, hi, from, to);
  return { face: { title, unit, scale, major, minor, div, arcs }, hands: [{ of, scale, shape: 'long' }] };
};
const pair = (d: Dial, a: (r: Readings) => number, b: (r: Readings) => number): Dial => ({ ...d, hands: [{ of: a, scale: d.face.scale, shape: 'long' }, { of: b, scale: d.face.scale, shape: 'half' }] });
const rounds = (r: Readings, w: number) => { const a = r.s.weapons?.[w]?.ammo; let n = 0; if (a) for (const q of a) n += q; return n; };
const engine = (r: Readings, side: 0 | 1) => {
  let k = 0, hp = 1;
  for (let i = 0; i < r.def.modules.length; i++) if (r.def.modules[i].type === 'engine' && k++ === side) { const m = r.s.modules[i]; hp = m && m.max > 0 ? m.hp / m.max : 1; }
  return hp > 0 ? r.rpm * (0.8 + 0.2 * Math.min(1, hp * 1.6)) : 0;
};

type Maker = Dial | ((...args: never[]) => Dial);
const nations = new Map<string, Record<string, Maker>>();
const partOf = (d: Dial, part: string | number) => (part === 'label' ? d.face.label : part === 'card' ? d.card?.label : d.hands[part as number].of);
known('dial', (name: string, dial: string, args: readonly unknown[] | null, part: string | number) => { const d = nations.get(name)![dial]; return partOf(typeof d === 'function' ? d(...args as never[]) : d, part)!; });
function nation<T extends Record<string, Maker>>(name: string, dials: T): T {
  const mark = (d: Dial, dial: string, args: readonly unknown[] | null) => {
    for (const part of ['label', 'card', ...d.hands.keys()]) { const f = partOf(d, part); if (f) tag(f, 'dial', [name, dial, args, part]); }
    return d;
  };
  const all = Object.fromEntries(Object.entries(dials).map(([dial, d]) => [dial, typeof d === 'function' ? (...args: never[]) => mark(d(...args), dial, args) : mark(d, dial, null)]));
  nations.set(name, all);
  return all as T;
}

export const US = nation('US', {
  speed: (red: number): Dial => speedo('AIR SPEED', 'MPH', MPH, [[0, 0], [50, 12], [100, 52], [200, 136], [300, 190], [400, 236], [500, 276], [600, 310], [700, 338]], 100, 20, red * MPH),
  alt: heights('ALTITUDE', '100 FEET', FT),
  gyro: compassCard('TURN INDICATOR'), horizon: horizon(), turn: turnBank('TURN & BANK'), clock,
  climb: vario('CLIMB', '1000 FT PER MIN', FT * 60, [1000, 2000, 4000, 6000], 1000),
  boost: simple('MANIFOLD PRESSURE', 'IN HG', (r) => 12 + r.boost * 55, 10, 75, 10, 5, [[26, 36, '#3f78b0'], [36, 46, GREEN], [66, 68, RED]]),
  rpm: (max: number): Dial => simple('REVS', 'RPM × 100', (r) => r.rpm * max, 0, 4500, 500, 100, [[1600, 2400, GREEN], [max * 0.99, max * 1.01, RED]], 100),
  coolant: simple('COOLANT', '°C', (r) => 40 + r.heat * 70, 0, 150, 50, 10, [[100, 110, GREEN], [121, 123, RED]]),
  oil: simple('OIL PRESS', 'LB SQ IN', (r) => r.oil * 80, 0, 100, 25, 5, [[70, 80, GREEN], [49, 51, RED]]),
  oilTemp: simple('OIL TEMP', '°C', (r) => 30 + r.heat * 50, 0, 100, 25, 5, [[70, 80, GREEN], [89, 91, RED]]),
  fuel: (gallons: number, step: number): Dial => simple('FUEL', 'GALLONS', (r) => r.fuel * gallons, 0, gallons, step, step / 5, [[0, gallons * 0.12, RED]]),
  suction: simple('SUCTION', 'IN HG', (r) => r.oil * 4.2, 0, 10, 2, 1, [[3.8, 4.4, GREEN]]),
  g: simple('G', '', (r) => r.s.gLoad, -4, 10, 2, 1, [[7.9, 8.1, RED], [-3.1, -2.9, RED]], 1, -200, 80),
  volts: simple('AMPERES', '', (r) => r.volts * 60, 0, 150, 50, 10),
});
export const DE = nation('DE', {
  speed: (red: number): Dial => speedo('Fahrt', 'km/h', 3.6, [[0, 0], [100, 22], [200, 72], [300, 118], [400, 162], [500, 204], [600, 244], [700, 282], [800, 314], [900, 342]], 100, 20, red * 3.6, 10),
  alt: { face: { title: 'Höhe', unit: 'km', scale: [[0, 0], [10, 360]], major: 1, minor: 0.1, label: (v: number) => (v === 10 ? '' : String(v)) }, hands: [{ of: (r: Readings) => r.alt * 0.036, wrap: true, shape: 'short' }, { of: (r: Readings) => r.alt * 0.36, wrap: true, shape: 'long' }] } as Dial,
  compass: compassCard('Kompaß'), horizon: horizon(), turn: turnBank('Wendezeiger', ['L', 'R']), clock,
  climb: vario('Vario', 'm/s', 1, [5, 10, 20, 30], 1),
  boost: simple('Ladedruck', 'ata', (r) => 0.45 + r.boost * 1.4, 0.4, 2, 0.4, 0.1, [[1.77, 1.8, RED]], 1, -150, 150),
  rpm: simple('U/min', '× 100', (r) => r.rpm * 2800, 0, 3600, 400, 200, [[2790, 2830, RED]], 100, -150, 150),
  coolant: simple('Kühlstoff', '°C', (r) => 40 + r.heat * 62, 0, 150, 50, 10, [[114, 117, RED]]),
  oil: simple('Schmierstoff', 'kg/cm²', (r) => r.oil * 8, 0, 12, 4, 1, [[4, 4.3, RED]]),
  fuel: simple('Kraftstoff', 'Liter', (r) => r.fuel * 400, 0, 400, 100, 20, [[0, 80, RED]]),
  rounds: (title: string, w: number, max: number, step: number): Dial => simple(title, 'Schuß', (r) => rounds(r, w), 0, max, step, step / 5, [[0, max * 0.1, RED]], 1, -120, 120),
});
export const RU = nation('RU', {
  speed: (red: number): Dial => speedo('СКОРОСТЬ', 'км/ч × 100', 3.6, [[0, 0], [100, 25], [200, 75], [300, 125], [400, 172], [500, 216], [600, 258], [700, 296], [800, 332]], 100, 20, red * 3.6, 100),
  alt: heights('ВЫСОТА', 'м × 100', 1, false), compass: compassCard('КУРС'), horizon: horizon('АГП'), turn: turnBank('ПОВОРОТ', ['Л', 'П']), clock,
  climb: vario('ПОДЪЁМ', 'м/с', 1, [5, 10, 20, 30], 1),
  boost: simple('НАДДУВ', 'мм рт. ст.', (r) => 350 + r.boost * 900, 300, 1600, 200, 100, [[1240, 1265, RED]], 100, -150, 150),
  rpm: simple('ОБОРОТЫ', 'об/мин × 100', (r) => r.rpm * 2150, 0, 3000, 500, 100, [[2140, 2170, RED]], 100, -150, 150),
  coolant: simple('ВОДА', '°C', (r) => 40 + r.heat * 62, 0, 125, 25, 5, [[109, 111, RED]]),
  oil: simple('МАСЛО', 'кг/см²', (r) => r.oil * 8, 0, 15, 5, 1, [[5.8, 6.2, RED]]),
  oilTemp: simple('МАСЛО', '°C', (r) => 30 + r.heat * 55, 0, 125, 25, 5, [[84, 86, RED]]),
  fuel: (litres: number, step: number): Dial => simple('БЕНЗИН', 'литры', (r) => r.fuel * litres, 0, litres, step, step / 5, [[0, litres * 0.12, RED]]),
  air: simple('ВОЗДУХ', 'атм', () => 42, 0, 60, 20, 5),
});
export const SU = nation('SU', {
  speed: (max: number, red: number): Dial => speedo('СКОРОСТЬ', 'км/ч × 100', 3.6, [[0, 0], [200, 40], [max * 0.5, 170], [max, 335]], 200, 50, red * 3.6, 100),
  slow: (red: number): Dial => speedo('СКОРОСТЬ', 'км/ч', 3.6, [[0, 0], [50, 18], [450, 330]], 50, 10, red * 3.6),
  alt: { face: { title: 'ВЫСОТА', unit: 'км', scale: [[0, 0], [10, 360]], major: 1, minor: 0.2, label: (v: number) => (v === 10 ? '' : String(v)) }, hands: [{ of: (r: Readings) => r.alt * 0.036, wrap: true, shape: 'short' }, { of: (r: Readings) => r.alt * 0.36, wrap: true, shape: 'long' }] } as Dial,
  horizon: horizon('КПП'),
  course: { ...compassCard('ПНП'), face: { title: 'ПНП', art: 'hsi' } } as Dial,
  climb: vario('ДА-200', 'м/с', 1, [20, 50, 100, 200], 1),
  attack: { face: { title: 'УГОЛ АТАКИ', unit: '°', scale: lin(-5, 30, -150, 60), major: 5, minor: 1, arcs: [[24, 30, RED]] }, hands: [{ of: (r: Readings) => r.s.aoa * DEG, scale: lin(-5, 30, -150, 60), shape: 'long' }] } as Dial,
  g: simple('ПЕРЕГРУЗКА', 'g', (r) => r.s.gLoad, -2, 10, 2, 1, [[8.4, 10, RED]], 1, -150, 130),
  rpm: pair(simple('ОБОРОТЫ', '%', () => 0, 0, 110, 20, 5, [[100, 103, RED]], 1, -150, 150), (r) => engine(r, 0) * 100, (r) => engine(r, 1) * 100),
  heat: pair(simple('ТЕМП. ГАЗА', '°C × 100', () => 0, 200, 1000, 200, 50, [[820, 850, RED]], 100, -140, 140), (r) => (engine(r, 0) > 0 ? 300 + engine(r, 0) * 430 : 60), (r) => (engine(r, 1) > 0 ? 300 + engine(r, 1) * 430 : 60)),
  fuel: (tonnes: number, step: number): Dial => simple('ТОПЛИВО', 'т', (r) => r.fuel * tonnes, 0, tonnes, step, step / 5, [[0, tonnes * 0.15, RED]]),
  mach: simple('ЧИСЛО М', '', (r) => r.mach, 0, 2.5, 0.5, 0.1, [[2.3, 2.5, RED]], 1, -140, 140),
  clock, hydraulics: simple('ГИДРО', 'кг/см²', (r) => r.oil * 210, 0, 300, 100, 20, [[200, 220, GREEN]]),
});
export const NATO = nation('NATO', {
  speed: (max: number, red: number): Dial => speedo('AIRSPEED', 'KNOTS × 100', KT, [[0, 0], [100, 34], [max * 0.5, 170], [max, 335]], 100, 20, red * KT, 100),
  slow: (red: number): Dial => speedo('AIRSPEED', 'KNOTS', KT, [[0, 0], [20, 12], [250, 330]], 50, 10, red * KT),
  alt: heights('ALT', '100 FT', FT), horizon: horizon(), clock,
  course: { ...compassCard('HSI'), face: { title: 'HSI', art: 'hsi' } } as Dial,
  climb: vario('VERTICAL VEL', '1000 FT / MIN', FT * 60, [1000, 2000, 4000, 6000], 1000),
  attack: { face: { title: 'AOA', unit: 'UNITS', scale: lin(0, 30, 150, -120), major: 5, minor: 1, arcs: [[19, 21, GREEN], [27, 30, RED]] }, hands: [{ of: (r: Readings) => 8 + r.s.aoa * DEG, scale: lin(0, 30, 150, -120), shape: 'long' }] } as Dial,
  rpm: (i: 0 | 1): Dial => simple('RPM', '%', (r) => engine(r, i) * 100, 0, 110, 20, 5, [[104, 110, RED]], 1, -140, 140),
  heat: (i: 0 | 1): Dial => simple('ITT', '°C × 100', (r) => (engine(r, i) > 0 ? 260 + engine(r, i) * 520 : 40), 0, 1200, 200, 50, [[865, 1200, RED]], 100),
  oil: (i: 0 | 1): Dial => simple('OIL', 'PSI', (r) => (engine(r, i) > 0 ? 30 + engine(r, i) * 38 : 0) * (0.4 + 0.6 * r.oil), 0, 100, 25, 5, [[55, 95, GREEN], [0, 30, RED]]),
  flow: (i: 0 | 1, max: number): Dial => simple('FUEL FLOW', 'PPH × 1000', (r) => engine(r, i) ** 2 * max * 0.85 * (r.s.afterburner ? 1.15 : 1), 0, max, max / 4, max / 20, [], 1000),
  nozzle: simple('NOZ POS', '%', (r) => (r.s.afterburner ? 82 : r.power > 0.95 ? 12 : 78 - r.power * 64), 0, 100, 20, 10),
  fuel: (lb: number, step: number): Dial => simple('FUEL QTY', 'LBS × 1000', (r) => r.fuel * lb, 0, lb, step, step / 5, [[0, lb * 0.13, RED]], 1000),
  g: simple('G', '', (r) => r.s.gLoad, -4, 10, 2, 1, [[8.9, 10, RED]], 1, -200, 80),
  hydraulics: simple('HYD PRESS', 'PSI × 1000', (r) => r.oil * 3000, 0, 4000, 1000, 200, [[2850, 3250, GREEN]], 1000),
});
const REVS: Scale = [[0, -150], [3000, 150]];
export const RADIAL = nation('RADIAL', {
  fuel: { face: { ...DE.fuel.face, scale: [[0, -140], [600, 140]], major: 200, minor: 50, arcs: [[0, 90, '#d0402f']] }, hands: [{ of: (r: Readings) => r.fuel * 524, scale: [[0, -140], [600, 140]], shape: 'long' }] } as Dial,
  rpm: { face: { ...RU.rpm.face, scale: REVS, arcs: [[2485, 2515, RED]] }, hands: [{ of: (r: Readings) => r.rpm * 2500, scale: REVS, shape: 'long' }] } as Dial,
  heads: { face: { ...RU.coolant.face, title: 'ЦИЛИНДРЫ', scale: [[0, -140], [350, 140]], major: 50, minor: 10, arcs: [[215, 220, RED]] }, hands: [{ of: (r: Readings) => 40 + r.heat * 165, scale: [[0, -140], [350, 140]], shape: 'long' }] } as Dial,
});
