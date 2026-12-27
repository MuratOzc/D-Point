import type { Bloc, VehicleClass } from '../../core/types/ids.ts';
import type { Pen } from './pen.ts';

const TRACK = 'M7.5 6.5h9a5.5 5.5 0 0 1 0 11h-9a5.5 5.5 0 0 1 0-11z';
export const CLASS_MARK: Record<VehicleClass, { d: string; solid?: string }> = {
  medium: { d: TRACK },
  heavy: { d: TRACK, solid: 'M7.5 10h9v4h-9z' },
  mbt: { d: TRACK, solid: TRACK },
  td: { d: `${TRACK}M6 17.4 12 6.6l6 10.8` },
  ifv: { d: `${TRACK}M4.2 7.6l15.6 8.8` },
  spaa: { d: 'M3.5 18h17M5.5 18a6.5 9.5 0 0 1 13 0M12 8.500V3.500' },
  light: { d: 'M4 17.5h13.500l3-3M8 17.5l1.500-5M15 17.5l-1.500-5M6.500 12.500h10.500l-2.500-5.500h-6z' },
  fighter: { d: 'M12 3.500 20 20l-8-4.500L4 20z' },
  attacker: { d: 'M12 3.500 20 16.500l-8-3.500-8 3.500zM6.500 20.500h11' },
  helicopter: { d: 'M3 6h18M12 6v3M12 9c3.200 0 4.500 2 4.500 4.500S14.800 18 12 18s-4.500-2-4.500-4.500S8.800 9 12 9zM12 18v3.500M9.500 21.500h5' },
  bomber: { d: 'M12 5.500 22.500 16l-10.500-3L1.500 16zM8 20h8M12 13v7' },
};
export const CLASS_NAME: Record<VehicleClass, string> = {
  medium: 'Medium tank', heavy: 'Heavy tank', mbt: 'Main battle tank', td: 'Tank destroyer', ifv: 'Infantry fighting vehicle', spaa: 'Anti-aircraft', light: 'Light vehicle', fighter: 'Fighter', attacker: 'Attack aircraft', helicopter: 'Helicopter', bomber: 'Bomber',
};
export const BLOC_SIGN: Record<Bloc, string> = {
  germany: 'M8.800 1H6V6H1V8.800H8.800zM15.200 1H18V6H23V8.800H15.200zM8.800 23H6V18H1V15.200H8.800zM15.200 23H18V18H23V15.200H15.200z',
  allies: 'M12 1.400 14.650 9.260 22.940 9.350 16.280 14.290 18.760 22.200 12 17.400 5.240 22.200 7.720 14.290 1.060 9.350 9.350 9.260z',
  nato: 'M12 0.6 14.19 9.81 23.4 12 14.19 14.19 12 23.4 9.81 14.19 0.6 12 9.81 9.81z',
  russia: 'M12 1.2 15.06 8.59 23.03 9.22 16.95 14.41 18.82 22.18 12 18 5.18 22.18 7.05 14.41 0.97 9.22 8.94 8.59zM10.41 10.62 5.72 10.76 9.43 13.63 8.12 18.14 12 15.5 15.88 18.14 14.57 13.63 18.28 10.76 13.59 10.62 12 6.2z',
};
const shapes = new Map<string, Path2D>();
const layer = (s: number, d: string, color: string, width = 0, rule: CanvasFillRule = 'nonzero') => (c: CanvasRenderingContext2D): void => {
  let shape = shapes.get(d);
  if (!shape) shapes.set(d, (shape = new Path2D(d)));
  c.scale(s, s);
  if (width) { c.strokeStyle = color; c.lineWidth = width; c.stroke(shape); } else { c.fillStyle = color; c.fill(shape, rule); }
};
export function drawSign(p: Pen, bloc: Bloc, x: number, y: number, size: number, color: string): void {
  const d = BLOC_SIGN[bloc], s = size / 24, far = size + s;
  p.path.fixed(`${bloc}${size.toFixed(2)}${color}`, x - size / 2, y - size / 2, [-s, -s, far, far], layer(s, d, 'rgba(14,17,19,.62)', 2), layer(s, d, color));
}
export function drawMark(p: Pen, cls: VehicleClass, x: number, y: number, size: number, color: string, halo = true): void {
  const { d, solid } = CLASS_MARK[cls], s = size / 24, pad = 2.7 * s, far = size + pad;
  p.path.stamp(`${cls}${size.toFixed(2)}${color}${halo}`, x - size / 2, y - size / 2, [-pad, -pad, far, far], ...(halo ? [layer(s, d, 'rgba(14,17,19,.62)', 5.4)] : []), ...(solid ? [layer(s, solid, color)] : []), layer(s, d, color, 2.3));
}
export type KillKind = 'shell' | 'mg' | 'cannon' | 'rocket' | 'missile' | 'bomb' | 'artillery' | 'nuke' | 'ram' | 'fire';
export const KILL_MARK: Record<KillKind, { w: number; d: string }> = {
  shell: { w: 44, d: 'M1 5h20v10H1zM23 5h7c6.500 0 10.500 2.700 13 5-2.500 2.300-6.500 5-13 5h-7z' },
  mg: { w: 48, d: 'M1 5.500l8 1.200V5h15v1.800h9V5.500h2.500v1.800H47v1.900H35.500v2H33V9.500h-3l3.500 9h-2.200L28 10v-.5h-4V11h-3.500l1.800 6h-3.800l-1.800-6H14l-1.500 3H10l.8-3L1 14z' },
  cannon: { w: 48, d: 'M1 5h8V3.500h9V6h13V4.500h3V6h13v3H34v1.500h-3V9H18v2.500H9V10H1zM10 13h4v5h-4z' },
  bomb: { w: 40, d: 'M2 2.500h6l6 5h3.500C20.500 5 24 4 28 4c5.500 0 9 3 11 6-2 3-5.500 6-11 6-4 0-7.500-1-10.500-3.500H14l-6 5H2l3-7.500z' },
  rocket: { w: 44, d: 'M1 3h5l5 4h23c4 0 7 1.400 9 3-2 1.600-5 3-9 3H11l-5 4H1l3-7z' },
  missile: { w: 46, d: 'M2 5h4l3.500 3.300h9L14.500 2h4.200l7 6.300H37c4 0 6 .8 8 1.700-2 .9-4 1.700-8 1.700H25.700l-7 6.300h-4.200l4-6.300h-9L6 15H2l2-5z' },
  artillery: { w: 44, d: 'M17 8L42 .800l1 3.300L20.500 12a6 6 0 1 1-11.300 1.800L1 18.500v-2.600l9-5.500A6 6 0 0 1 17 8zm-2 2.800a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  ram: { w: 44, d: 'M1 9h6l2-4h9l1.500 3.500H26v5q0 2.500-2.500 2.500h-20Q1 16 1 13.500zM35 1l-1.500 6L40 4l-3.500 5.500 7 .5-7 .500L40 16l-6.500-3 1.500 6-4.500-5.500L28 17V3l2.500 3.500z' },
  fire: { w: 18, d: 'M9.500.500c1 4 6.500 6 6.500 11.500 0 4.500-3 7.500-7 7.500s-7-3-7-7c0-3 1.500-5 3-6.500.300 1.800 1 2.800 2 3.200C7 6 7.500 2.800 9.500.500z' },
  nuke: { w: 26, d: 'M13 .500c5 0 8.500 2.500 8.500 5.500 2 .5 3.500 1.700 3.500 3 0 2-3.500 3-8.500 3l.8 4.500q3.200.500 3.700 3h-16q.5-2.500 3.700-3l.8-4.500C4.500 12 1 11 1 9c0-1.300 1.500-2.500 3.500-3C4.500 3 8 .500 13 .500z' },
};
export function drawKillMark(p: Pen, kind: KillKind, x: number, y: number, size: number, color: string): void {
  const { w, d } = KILL_MARK[kind], s = size / 20;
  p.path.stamp(`${kind}${size.toFixed(2)}${color}`, x, y - size / 2, [0, 0, w * s, size], layer(s, d, color, 0, 'evenodd'));
}

export type Harm = 'man' | 'gun' | 'breech' | 'engine' | 'track' | 'ammo' | 'fuel' | 'flame' | 'turret' | 'aim' | 'wing' | 'rotor' | 'wire';
const HARM: Record<Harm, string> = {
  man: 'M12 2.500a4.800 4.800 0 1 1 0 9.600 4.800 4.800 0 0 1 0-9.600zM2.500 22.500c0-6.500 3.800-9 9.500-9s9.500 2.500 9.500 9z',
  gun: 'M2 11h7V9h5l8-1.500v2L14 13v3H2z', breech: 'M3 7h9v10H3zM12 10h9M12 14h9M7 7v10', engine: 'M4 9h3V7h8v2h2l3 3v5h-4l-1 2H8l-1-2H4zM1.500 10v6M10 7V4M7.500 4h5',
  track: 'M7 6.500h10a5.500 5.500 0 0 1 0 11H7a5.500 5.500 0 0 1 0-11zM6 12h2M11 12h2M16 12h2', ammo: 'M4 20V10q0-4 2.500-7Q9 6 9 10v10zM15 20V10q0-4 2.500-7Q20 6 20 10v10zM4 16h5M15 16h5',
  fuel: 'M5 21V4h9v17zM5 10h9M14 8l4 2v7a1.500 1.500 0 0 0 3 0V9l-3-3M3 21h13', flame: 'M12.500 2c1 4.500 6 6.500 6 12a6.500 6.500 0 0 1-13 0c0-3 1.500-4.500 3-6 .3 1.800 1 2.800 2 3.200C10 8 10.500 4.500 12.500 2z',
  turret: 'M4 13l3-6h9l3 6zM16 9h7M2 17h20', aim: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM12 2v6M12 16v6M2 12h6M16 12h6', wing: 'M12 3v18M12 9L2 13v2l10-2 10 2v-2zM8 20l4-2 4 2',
  rotor: 'M2 5h20M12 5v4M5 15a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v2H8zM7 21h12', wire: 'M12 11v10M8 21h8M8.500 7.500a5 5 0 0 0 0 7M15.500 7.500a5 5 0 0 1 0 7M5.500 4.500a9 9 0 0 0 0 13M18.500 4.500a9 9 0 0 1 0 13',
};
export function drawHarm(p: Pen, id: Harm, x: number, y: number, size: number, color: string): void {
  const s = size / 24;
  p.path.fixed(`${id}${size.toFixed(2)}${color}`, x - size / 2, y - size / 2, [0, 0, size, size], layer(s, HARM[id], color, id === 'man' ? 0 : 2));
}
