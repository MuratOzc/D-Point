import type { VehicleDef } from '../../core/types/vehicles.ts';
import { isSled } from '../../content/index.ts';

const SIGNS = {
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
  lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
  undo: '<path d="M8 4L3 9l5 5M3 9h11a6 6 0 0 1 0 12h-4"/>',
  changing: '<path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4"/>',
  clear: '<circle cx="12" cy="12" r="4.500"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  fair: '<path d="M7 19h10a4 4 0 0 0 .5-8 5.500 5.500 0 0 0-10.500 1A3.600 3.600 0 0 0 7 19zM5 8a3.500 3.500 0 0 1 5-3M4 3.500l1 1.200M9.500 1.500v1.500M2 9h1.500"/>',
  overcast: '<path d="M7 18h10a4.200 4.200 0 0 0 .5-8.400 6 6 0 0 0-11.500 1.200A3.700 3.700 0 0 0 7 18z"/>',
  rain: '<path d="M7 14h10a4 4 0 0 0 .5-8 5.500 5.500 0 0 0-10.500 1A3.600 3.600 0 0 0 7 14zM8 17l-1 4M12.500 17l-1 4M17 17l-1 4"/>',
  storm: '<path d="M7 13h10a4 4 0 0 0 .5-8 5.500 5.500 0 0 0-10.500 1A3.600 3.600 0 0 0 7 13zM13 11l-3 5h4l-3 6"/>',
  fog: '<path d="M4 8h16M2 12h14M19 12h3M5 16h16M7 20h9M8 4h9"/>',
  snow: '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10M9.500 3.500L12 6l2.500-2.500M9.500 20.500L12 18l2.500 2.500"/>',
  blizzard: '<path d="M2 8h12a3 3 0 1 0-3-3M2 12h17a2.500 2.500 0 1 1-2.500 2.500M2 16h9a2.500 2.500 0 1 1-2.500 2.500"/>',
  dust: '<path d="M2 7h15a3 3 0 1 0-3-3M4 12h16M2 17h11a2.500 2.500 0 1 1-2.500 2.500M17 16.500h4"/>',
  rows: '<path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h.01"/><path d="M16 4.500v5M10 9.500v5M18 14.500v5"/>',
  shut: '<path d="M5 5l14 14M19 5L5 19" stroke-width="3"/>',
  copy: '<path d="M8 8h12v12H8zM16 8V4H4v12h4"/>',
  warn: '<path d="M12 3l10 18H2zM12 10v5M12 17.500v1"/>',
  check: '<path d="M4 12.500l5 5L20 6.500"/>',
  turn: '<path d="M3 12c0-3 4-5 9-5s9 2 9 5-4 5-9 5M12 13l-3 4 3 4"/>',
  none: '<circle cx="12" cy="12" r="8"/><path d="M6.500 17.500l11-11"/>',
  leaf: '<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15zM5 19l8-8"/>',
  back: '<path d="M15 4l-8 8 8 8" stroke-width="3"/>', next: '<path d="M9 4l8 8-8 8" stroke-width="3"/>',
};
export type Sign = keyof typeof SIGNS;
const LOZ = 'M4 7h16l3 5-3 5H4l-3-5z';
const KINDS = {
  light: `<path d="${LOZ}M12 7v10"/>`,
  medium: `<path d="${LOZ}M9 7v10M15 7v10"/>`,
  heavy: `<path d="${LOZ}" class="f"/>`,
  mbt: `<path d="${LOZ}" class="f"/>`,
  ifv: `<path d="${LOZ}M1 12h22"/>`,
  td: '<path d="M2 6h20L12 19z"/>',
  spaa: '<path d="M3 17h18M6 14L10 4M12 14V3M18 14L14 4"/>',
  sled: '<path d="M2 18h17q3 0 3-4M6 18v-6h9v6M10 12V5M6 5h8"/>',
  car: '<circle cx="7" cy="16" r="3"/><circle cx="17" cy="16" r="3"/><path d="M2 12l3-5h13l4 5"/>',
  fighter: '<path class="f" d="M12 2l2 7 9 5-9 0-1 6h-2l-1-6-9 0 9-5z"/>',
  attacker: '<path class="f" d="M12 2l2 6h9v4h-9l-1 6 3 3H8l3-3-1-6H1V8h9z"/>',
  bomber: '<path class="f" d="M12 1l2 6 9 1v4l-9 0-1 7 4 2v2H7v-2l4-2-1-7-9 0V8l9-1zM5 5h2v3H5zM17 5h2v3h-2z"/>',
  helicopter: '<path d="M2 5h20M12 5v4M5 13q0-4 7-4t6 5l5 2-6 1q-12 1-12-4zM6 21h11"/>',
};
export type Kind = keyof typeof KINDS;
const KIND_NAME: Record<Kind, string> = { light: 'Light tank', car: 'Armoured car', medium: 'Medium tank', heavy: 'Heavy tank', mbt: 'Battle tank', ifv: 'Fighting vehicle', td: 'Tank destroyer', spaa: 'Anti-aircraft', sled: 'Sled', fighter: 'Fighter', attacker: 'Attack aircraft', bomber: 'Bomber', helicopter: 'Helicopter' };
export const KIND_GROUP: Record<Kind, string> = { light: 'Light', car: 'Light', medium: 'Medium', heavy: 'Heavy', mbt: 'Battle tanks', ifv: 'Fighting vehicles', td: 'Tank destroyers', spaa: 'Anti-aircraft', sled: 'Sleds', fighter: 'Fighters', attacker: 'Attack aircraft', bomber: 'Bombers', helicopter: 'Helicopters' };
export const kindOf = (d: VehicleDef): Kind => (isSled(d) ? 'sled' : d.id === 'puma' ? 'car' : d.cls);
export const kindName = (d: VehicleDef): string => KIND_NAME[kindOf(d)];

const Svg = ({ d, className }: { d: string; className: string }) => <svg className={className} viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />;
export const Icon = ({ name, className = '' }: { name: Sign; className?: string }) => <Svg d={SIGNS[name]} className={`ic ${className}`} />;
export const KindIcon = ({ kind, className = '' }: { kind: Kind; className?: string }) => <Svg d={KINDS[kind]} className={`ic ${className}`} />;
export const Man = () => <svg className="man" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="6" r="5" /><path d="M1 22c0-7 4-10 10-10s10 3 10 10z" /></svg>;

const PAD: Record<string, [string, string]> = { A: ['A', '<path d="M6 6l12 12M18 6L6 18"/>'], B: ['B', '<circle cx="12" cy="12" r="7"/>'], X: ['X', '<path d="M6 6h12v12H6z"/>'], Y: ['Y', '<path d="M12 5l8 13H4z"/>'] };
const SHOULDER: Record<string, string> = { LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2' };
export function PadSign({ name, ps }: { name: string; ps: boolean }) {
  const round = PAD[name];
  if (!round) return <span className="key bump">{(ps && SHOULDER[name]) || name}</span>;
  return <span className="key round">{ps ? <Svg d={round[1]} className="" /> : round[0]}</span>;
}
const CROSS = 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z';
export const Arrows = ({ way, pad }: { way: 'dpad' | 'lr'; pad: boolean }) => (
  <svg className="kd" viewBox="0 0 24 24" aria-hidden="true">
    {way === 'dpad' ? <path d={pad ? CROSS : 'M12 2l5 6H7zM12 22l5-6H7zM2 12l6-5v10zM22 12l-6-5v10z'} /> : pad ? <><path d={CROSS} opacity=".4" /><path d="M2 9h7v6H2zM15 9h7v6h-7z" /></> : <path d="M2 12l7-6v12zM22 12l-7-6v12z" />}
  </svg>
);
export const Turn = ({ pad }: { pad: boolean }) => (pad ? <span className="key round">R</span> : <svg className="kd" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v18H7zM11 5v5h2V5z" fillRule="evenodd" /></svg>);
