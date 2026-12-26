import type { Bloc, VehicleClass } from '../../core/types/ids.ts';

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
const signs = new Map<Bloc, Path2D>();
export function drawSign(c: CanvasRenderingContext2D, bloc: Bloc, x: number, y: number, size: number, color: string): void {
  let p = signs.get(bloc);
  if (!p) signs.set(bloc, (p = new Path2D(BLOC_SIGN[bloc])));
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.strokeStyle = 'rgba(8,11,9,.62)';
  c.lineWidth = 2;
  c.stroke(p);
  c.fillStyle = color;
  c.fill(p);
  c.restore();
}
const paths = new Map<VehicleClass, { line: Path2D; solid: Path2D | null }>();
export function drawMark(c: CanvasRenderingContext2D, cls: VehicleClass, x: number, y: number, size: number, color: string, halo = true): void {
  let p = paths.get(cls);
  if (!p) { const m = CLASS_MARK[cls]; p = { line: new Path2D(m.d), solid: m.solid ? new Path2D(m.solid) : null }; paths.set(cls, p); }
  const s = size / 24;
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(s, s);
  if (halo) { c.strokeStyle = 'rgba(8,11,9,.62)'; c.lineWidth = 5.4; c.stroke(p.line); }
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = 2.3;
  if (p.solid) c.fill(p.solid);
  c.stroke(p.line);
  c.restore();
}
export function foeArrow(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, solid: boolean, halo = true): void {
  c.beginPath();
  c.moveTo(x - s * 0.55, y - s); c.lineTo(x, y); c.lineTo(x + s * 0.55, y - s);
  if (solid) { c.lineTo(x, y - s * 0.72); c.closePath(); }
  c.lineJoin = c.lineCap = 'round';
  if (halo) { c.strokeStyle = 'rgba(8,11,9,.8)'; c.lineWidth = s * 0.52; c.stroke(); }
  c.strokeStyle = c.fillStyle = color;
  c.lineWidth = s * (solid ? 0.12 : 0.24);
  c.stroke();
  if (solid) c.fill();
  c.lineCap = 'butt';
}

export type KillKind = 'ap' | 'dart' | 'heat' | 'he' | 'gun' | 'rocket' | 'missile' | 'bomb' | 'artillery' | 'nuke' | 'ram' | 'fire';
const round = (x: number) => `M${x} 19V7.500c0-3 1.300-5 3-6.500 1.700 1.500 3 3.500 3 6.500V19zM${x} 9.500h6v1.700h-6z`;
export const KILL_MARK: Record<KillKind, { w: number; solid: string; line?: string }> = {
  ap: { w: 30, solid: 'M1 4h15c6 0 10 3 13 6-3 3-7 6-13 6H1zM5.500 4h2v12h-2z' },
  dart: { w: 32, solid: 'M1 3h4l6 5.200h14l6 1.800-6 1.800H11L5 17H1l2-7z' },
  heat: { w: 31, solid: 'M1 3.500h12l6 4.500h11v4H19l-6 4.500H1zM12.500 6.500v7L5 10z' },
  he: { w: 31, solid: 'M1 4.500h9c4.500 0 8 2.500 10 5.500-2 3-5.500 5.500-10 5.500H1z', line: 'M23.500 10h6M21.500 5l4.500-3.500M21.500 15l4.500 3.500' },
  gun: { w: 24, solid: round(1) + round(9) + round(17) },
  rocket: { w: 32, solid: 'M9 2h4.500l3.500 4h6c4 0 6.500 2 8.500 4-2 2-4.500 4-8.500 4h-6l-3.500 4H9l1.500-4.500v-7z', line: 'M1 10h6.500M3.500 5.500h3M3.500 14.500h3' },
  missile: { w: 32, solid: 'M1 4h3l3.500 4h5l2-3.500H17V8h4l3.500 2-3.500 2h-4v3.500h-2.500l-2-3.500h-5L4 16H1l1.500-4V8z', line: 'M26 6.500c1.500 2 1.500 5 0 7M29.500 4c2 3.500 2 8.500 0 12' },
  bomb: { w: 18, solid: 'M9 19.500C5 17.500 2.500 14.500 2.500 11c0-2.500 1.300-4.200 3-5.500L3 .500h12l-2.500 5c1.700 1.300 3 3 3 5.500 0 3.500-2.500 6.500-6.500 8.500z' },
  artillery: { w: 30, solid: 'M9 7.500 27 .500l1.500 3.700L15 10.500z', line: 'M16 13.500a4.500 4.500 0 1 1-9 0 4.500 4.500 0 0 1 9 0zM6.500 15 1 18.500' },
  nuke: { w: 20, solid: 'M11.700 7.060 14.750 1.770A9.500 9.500 0 0 1 19.500 10H13.400A3.400 3.400 0 0 0 11.700 7.060zM6.600 10H.500A9.500 9.500 0 0 1 5.250 1.770L8.300 7.060A3.400 3.400 0 0 0 6.600 10zM11.700 12.940 14.750 18.230A9.500 9.500 0 0 1 5.250 18.230L8.300 12.940A3.400 3.400 0 0 0 11.700 12.940zM11.900 10a1.900 1.900 0 1 1-3.800 0 1.900 1.900 0 0 1 3.800 0z' },
  ram: { w: 32, solid: 'M1 4.500h8l5.500 5.500L9 15.500H1zM31 4.500h-8L17.500 10l5.500 5.500h8z', line: 'M16 .800v3.700M16 15.500v3.700' },
  fire: { w: 18, solid: 'M9.500.500c1 4 6.500 6 6.500 11.500 0 4.500-3 7.500-7 7.500s-7-3-7-7c0-3 1.500-5 3-6.500.300 1.800 1 2.800 2 3.200C7 6 7.500 2.800 9.500.500zM9 17.500c-2 0-3.200-1.300-3.200-3 0-1.800 1.600-2.700 2.700-4.500 1.400 1.300 3.500 2.500 3.500 4.600 0 1.700-1.200 2.900-3 2.900z' },
};
const killPaths = new Map<KillKind, { solid: Path2D; line: Path2D | null }>();
export function drawKillMark(c: CanvasRenderingContext2D, kind: KillKind, x: number, y: number, size: number, color: string): void {
  let p = killPaths.get(kind);
  if (!p) { const m = KILL_MARK[kind]; p = { solid: new Path2D(m.solid), line: m.line ? new Path2D(m.line) : null }; killPaths.set(kind, p); }
  c.save();
  c.translate(x, y - size / 2);
  c.scale(size / 20, size / 20);
  c.strokeStyle = 'rgba(8,11,9,.84)';
  c.lineWidth = 3.4;
  c.stroke(p.solid);
  if (p.line) { c.lineWidth = 5.8; c.stroke(p.line); }
  c.strokeStyle = c.fillStyle = color;
  c.fill(p.solid, 'evenodd');
  if (p.line) { c.lineWidth = 2.4; c.stroke(p.line); }
  c.restore();
}

