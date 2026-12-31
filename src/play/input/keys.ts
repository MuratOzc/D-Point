import { named } from '../../words/index.ts';
import { SPOKEN, codeFor, touching } from './touching.ts';

export type Realm = 'ground' | 'air' | 'common';
export type Grasp = 'hold' | 'toggle';
export interface Use {
  group: string;
  text: string;
  rotor?: string | null;
  codes: readonly string[];
  where?: 'sight' | 'outside';
  grasp?: Grasp;
  held?: true;
}
interface Row { id: string; ground?: Use; air?: Use; common?: Use; }

const DRIVE = 'Drive', SHOOT = 'Aim and fire', LOOK = 'Look', LIVE = 'Support and repair', FLY = 'Fly', HIT = 'Attack', ANY = 'In any vehicle';
const ROWS = [
  { id: 'forward', ground: { group: DRIVE, text: 'Drive forwards', codes: ['KeyW'] } },
  { id: 'back', ground: { group: DRIVE, text: 'Brake, then reverse', codes: ['KeyS'] } },
  { id: 'left', ground: { group: DRIVE, text: 'Steer left', codes: ['KeyA'] } },
  { id: 'right', ground: { group: DRIVE, text: 'Steer right', codes: ['KeyD'] } },
  { id: 'gearUp', ground: { group: DRIVE, text: 'Drive by itself: one step faster', codes: ['KeyE'] } },
  { id: 'gearDown', ground: { group: DRIVE, text: 'Drive by itself: one step slower, then reverse', codes: ['KeyQ'] } },
  { id: 'tow', ground: { group: DRIVE, text: 'Hook on to a friend or a wreck, or let go', codes: ['Digit0'] } },

  { id: 'noseDown', air: { group: FLY, text: 'Nose down', rotor: 'Fly ahead', codes: ['KeyW'] } },
  { id: 'noseUp', air: { group: FLY, text: 'Nose up', rotor: 'Brake, then fly back', codes: ['KeyS'] } },
  { id: 'rollLeft', air: { group: FLY, text: 'Roll left', rotor: 'Slide to the left', codes: ['KeyA'] } },
  { id: 'rollRight', air: { group: FLY, text: 'Roll right', rotor: 'Slide to the right', codes: ['KeyD'] } },
  { id: 'rudderLeft', air: { group: FLY, text: 'Rudder left', rotor: 'Turn left', codes: ['KeyQ'] } },
  { id: 'rudderRight', air: { group: FLY, text: 'Rudder right', rotor: 'Turn right', codes: ['KeyE'] } },
  { id: 'powerUp', air: { group: FLY, text: 'More power. Past 100 % is emergency power or afterburner', rotor: 'Climb', codes: ['ShiftLeft', 'WheelUp'], where: 'outside' } },
  { id: 'powerDown', air: { group: FLY, text: 'Less power. On the ground: wheel brakes', rotor: 'Sink', codes: ['ControlLeft', 'WheelDown'], where: 'outside' } },
  { id: 'flaps', air: { group: FLY, text: 'Flaps: up, combat, take-off, landing', rotor: 'Hover on the spot, press again to fly on', codes: ['KeyF'] } },
  { id: 'landingGear', air: { group: FLY, text: 'Landing gear', rotor: null, codes: ['KeyG'] } },

  { id: 'fire', ground: { group: SHOOT, text: 'Fire the main gun. In the binoculars: turn the gun to what you see', codes: ['Mouse0'] }, air: { group: HIT, text: 'Fire the guns', codes: ['Mouse0'] } },
  { id: 'mg', ground: { group: SHOOT, text: 'Fire the machine guns', codes: ['Space'] } },
  { id: 'sight', ground: { group: SHOOT, text: 'Gunner sight', codes: ['ShiftLeft'], grasp: 'toggle' }, air: { group: HIT, text: 'Bombsight, bombers only', rotor: null, codes: ['KeyB'] } },
  { id: 'magnify', ground: { group: SHOOT, text: 'Switch the magnification of the sight and keep it', codes: ['KeyZ'], where: 'sight' } },
  { id: 'range', ground: { group: SHOOT, text: 'Measure the distance. A laser also sets the sight to it', codes: ['KeyR'] } },
  { id: 'zeroUp', ground: { group: SHOOT, text: 'Set the sight 50 m farther', codes: ['WheelDown', 'PageUp'], where: 'sight' } },
  { id: 'zeroDown', ground: { group: SHOOT, text: 'Set the sight 50 m nearer', codes: ['WheelUp', 'PageDown'], where: 'sight' } },
  { id: 'round1', ground: { group: SHOOT, text: 'Load the first kind of round', codes: ['Digit1'] } },
  { id: 'round2', ground: { group: SHOOT, text: 'Load the second kind of round', codes: ['Digit2'] } },
  { id: 'round3', ground: { group: SHOOT, text: 'Load the third kind of round', codes: ['Digit3'] } },
  { id: 'round4', ground: { group: SHOOT, text: 'Load the fourth kind of round', codes: ['Digit4'] } },
  { id: 'switchWeapon', ground: { group: SHOOT, text: 'Switch between gun and missiles or rockets', codes: ['KeyX'] }, air: { group: HIT, text: 'Switch between bombs, rockets and missiles', rotor: 'Switch between missiles and rockets', codes: ['KeyX'] } },
  { id: 'thermal', ground: { group: SHOOT, text: 'Thermal picture, modern tanks only', codes: ['KeyT'] } },

  { id: 'drop', air: { group: HIT, text: 'Drop or launch what is selected', rotor: 'Launch what is selected', codes: ['Space'] } },
  { id: 'store1', air: { group: HIT, text: 'Choose the first weapon', codes: ['Digit1'] } },
  { id: 'store2', air: { group: HIT, text: 'Choose the second weapon', codes: ['Digit2'] } },
  { id: 'store3', air: { group: HIT, text: 'Choose the third weapon', rotor: null, codes: ['Digit3'] } },
  { id: 'store4', air: { group: HIT, text: 'Choose the fourth weapon', rotor: null, codes: ['Digit4'] } },
  { id: 'store5', air: { group: HIT, text: 'Choose the fifth weapon', rotor: null, codes: ['Digit5'] } },
  { id: 'salvo', air: { group: HIT, text: 'Bombs or rockets for each press', rotor: 'Rockets for each press', codes: ['KeyT'] } },
  { id: 'lock', air: { group: HIT, text: 'Lock an aircraft in front of you', rotor: null, codes: ['KeyR'] } },
  { id: 'flares', air: { group: HIT, text: 'Flares against heat seekers', codes: ['KeyZ'] } },

  { id: 'zoom', ground: { group: LOOK, text: 'Zoom, in the sight and outside', codes: ['Mouse2'], grasp: 'hold' }, air: { group: LOOK, text: 'Zoom, in the cockpit and outside', codes: ['Mouse2'], grasp: 'hold' } },
  { id: 'freeLook', ground: { group: LOOK, text: 'Look around while the turret stays', codes: ['AltLeft'], grasp: 'hold' }, air: { group: LOOK, text: 'Look around while the aircraft keeps its course', codes: ['KeyC', 'AltLeft'], grasp: 'hold' } },
  { id: 'binoculars', ground: { group: LOOK, text: 'Binoculars, from outside or from the sight', codes: ['KeyB'], grasp: 'hold' } },
  { id: 'camNear', ground: { group: LOOK, text: 'Camera closer', codes: ['WheelUp'], where: 'outside' }, air: { group: LOOK, text: 'Magnify the bombsight', rotor: null, codes: ['WheelUp'], where: 'sight' } },
  { id: 'camFar', ground: { group: LOOK, text: 'Camera farther back', codes: ['WheelDown'], where: 'outside' }, air: { group: LOOK, text: 'See more in the bombsight', rotor: null, codes: ['WheelDown'], where: 'sight' } },
  { id: 'scout', ground: { group: LOOK, text: 'Mark the enemy you look at for your team', codes: ['KeyV'] } },
  { id: 'cockpit', air: { group: LOOK, text: 'Cockpit or outside view', codes: ['KeyV'] } },
  { id: 'follow', air: { group: LOOK, text: 'Follow your bomb or missile. The aircraft flies level meanwhile', codes: ['KeyU'], held: true } },

  { id: 'artillery', ground: { group: LIVE, text: 'Artillery: opens the map to choose the target', codes: ['Digit5'] } },
  { id: 'extinguish', ground: { group: LIVE, text: 'Put out a fire', codes: ['Digit6'] } },
  { id: 'repair', ground: { group: LIVE, text: 'Repair while stopped, or put out a fire', codes: ['KeyF'] } },
  { id: 'smoke', ground: { group: LIVE, text: 'Smoke in front of the turret', codes: ['KeyG'] } },

  { id: 'map', common: { group: ANY, text: 'Map. A click there warns your team', codes: ['KeyM'], grasp: 'hold' } },
  { id: 'ping', common: { group: ANY, text: 'Show your team the point you look at', codes: ['Mouse1'] } },
  { id: 'radio', common: { group: ANY, text: 'Radio messages', codes: ['KeyY'], held: true } },
  { id: 'chat', common: { group: ANY, text: 'Write to your team', codes: ['Enter', 'NumpadEnter'] } },
  { id: 'scores', common: { group: ANY, text: 'Scores', codes: ['Tab'] } },
  { id: 'bail', common: { group: ANY, text: 'Leave the vehicle', codes: ['KeyJ'], held: true } },
  { id: 'hideTips', common: { group: ANY, text: 'Hide the first battle tips', codes: ['KeyH'] } },
] as const satisfies readonly Row[];

export type ActionId = (typeof ROWS)[number]['id'];
export type Action = Row & { id: ActionId };
export const ACTIONS: readonly Action[] = ROWS;
export type KeyChoice = Record<Realm, Partial<Record<ActionId, readonly string[]>>>;
export type GraspChoice = Partial<Record<ActionId, Grasp>>;
export const REALMS: readonly Realm[] = ['ground', 'air', 'common'];
export const SLOTS = 2;

const BY_ID = new Map<string, Action>(ACTIONS.map((a) => [a.id, a]));
export const noChoice = (): KeyChoice => ({ ground: {}, air: {}, common: {} });
let chosen: KeyChoice = noChoice(), grasps: GraspChoice = {};
export function applyKeys(keys: KeyChoice, how: GraspChoice): void { chosen = keys; grasps = how; }
/** Another way to give the same commands. While it is `on`, every label and hold or toggle is its own. */
export interface Hand { on: boolean; keys: KeyChoice; instead: Partial<Record<ActionId, ActionId>>; has(code: string): boolean; graspOf(id: ActionId, start: Grasp): Grasp; label(code: string): string; }
let other: Hand | null = null;
export function lend(h: Hand): void { other = h; }
const inUse = () => (other?.on ? other.keys : chosen);

const realmOf = (a: Action, realm?: Realm) => (realm && a[realm] ? realm : a.common ? 'common' : a.ground ? 'ground' : 'air');
export function codesOf(id: ActionId, realm?: Realm, from: KeyChoice = chosen): readonly string[] {
  const a = BY_ID.get(id)!, r = realmOf(a, realm);
  return realm && !a[realm] && !a.common ? [] : from[r][id] ?? a[r]!.codes;
}
export const hits = (code: string, id: ActionId, realm?: Realm): boolean => code === codeFor(id) || codesOf(id, realm, other?.has(code) ? other.keys : chosen).includes(code);
export const isHeld = (held: ReadonlySet<string>, id: ActionId, realm: Realm): boolean => held.has(codeFor(id)) || codesOf(id, realm).some((c) => held.has(c)) || (other !== null && other.on && codesOf(id, realm, other.keys).some((c) => held.has(c)));
export const tiltOf = (tilts: ReadonlyMap<string, number>, id: ActionId, realm: Realm): number => tilts.get(codeFor(id)) ?? codesOf(id, realm, inUse()).reduce((most, c) => Math.max(most, tilts.get(c) ?? 0), 0);
const choice = (a: Action) => a.ground?.grasp ?? a.air?.grasp ?? a.common?.grasp;
export function graspOf(id: ActionId, own = false): Grasp { const start = choice(BY_ID.get(id)!); return !start ? 'hold' : touching.on && !own ? 'toggle' : other?.on && !own ? other.graspOf(id, start) : grasps[id] ?? start; }
export const codeOf = (e: Event): string => (e instanceof KeyboardEvent ? e.code : e instanceof WheelEvent ? (e.deltaY < 0 ? 'WheelUp' : 'WheelDown') : e instanceof MouseEvent ? `Mouse${e.button}` : '');

const NAMES: Record<string, string> = {
  Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Wheel up', WheelDown: 'Wheel down',
  ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', AltLeft: 'Left Alt', AltRight: 'Right Alt', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', CapsLock: 'Caps Lock',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', PageUp: 'Page up', PageDown: 'Page down', Escape: 'Esc', ContextMenu: 'Menu key', Backspace: 'Backspace', Delete: 'Del', Insert: 'Ins',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '<', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  NumpadEnter: 'Num Enter', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .',
};
const PRINTED = /^(Key[A-Z]|Backquote|Minus|Equal|Bracket(Left|Right)|(Intl)?Backslash|Semicolon|Quote|Comma|Period|Slash)$/;
const labels = new Map<string, string>();
let layout: ReadonlyMap<string, string> | null = null;
if (typeof navigator !== 'undefined') void (navigator as Navigator & { keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> } }).keyboard?.getLayoutMap?.().then((m) => { layout = m; labels.clear(); }, () => {});
export function codeLabel(code: string): string {
  if (other?.has(code)) return other.label(code);
  let label = labels.get(code);
  if (label === undefined) labels.set(code, (label = labelOf(code)));
  return label;
}
function labelOf(code: string): string {
  const own = PRINTED.test(code) ? layout?.get(code) : undefined;
  if (own?.trim()) return own.toLocaleUpperCase([...layout!.values()].includes('ı') ? 'tr' : 'en');
  return NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
export const NO_KEY = 'no key';
export function codeNow(id: ActionId, realm?: Realm): string | undefined {
  const c = codesOf(id, realm, inUse())[0], twin = other?.on ? other.instead[id] : undefined;
  return c ?? (twin && codesOf(twin, realm, other!.keys)[0]);
}
export const keyLabel = (id: ActionId, realm?: Realm): string => { const spoken = touching.on && SPOKEN[id]; if (spoken) return named(spoken); const c = codeNow(id, realm); return named(c === undefined ? NO_KEY : codeLabel(c)); };
export function pairLabel(a: ActionId, b: ActionId, realm?: Realm): string {
  const x = codeNow(a, realm), y = codeNow(b, realm);
  return x?.startsWith('Wheel') && y?.startsWith('Wheel') ? named('Wheel') : `${keyLabel(a, realm)} / ${keyLabel(b, realm)}`;
}

export interface KeySeat { realm: Realm; id: ActionId; }
export function rivals(from: KeyChoice, { realm, id }: KeySeat, code: string): KeySeat[] {
  const place = BY_ID.get(id)![realm]?.where, out: KeySeat[] = [];
  for (const r of REALMS) {
    if (r !== realm && r !== 'common' && realm !== 'common') continue;
    for (const a of ACTIONS) {
      const u = a[r];
      if (!u || (a.id === id && r === realm) || (place && u.where && place !== u.where)) continue;
      if (codesOf(a.id, r, from).includes(code)) out.push({ realm: r, id: a.id });
    }
  }
  return out;
}
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((c, i) => c === b[i]);
function put(from: KeyChoice, { realm, id }: KeySeat, codes: readonly string[]): KeyChoice {
  const mine = { ...from[realm] };
  if (same(codes, BY_ID.get(id)![realm]!.codes)) delete mine[id]; else mine[id] = codes;
  return { ...from, [realm]: mine };
}
export function assign(from: KeyChoice, seat: KeySeat, slot: number, code: string | null): { keys: KeyChoice; lost: KeySeat[] } {
  const list = [...codesOf(seat.id, seat.realm, from)], at = Math.min(slot, list.length);
  if (code === null) list.splice(at, 1);
  else {
    const had = list.indexOf(code);
    if (had >= 0 && had !== at) list.splice(had, 1);
    list[Math.min(at, list.length)] = code;
  }
  return clear(put(from, seat, list.slice(0, SLOTS)), seat, code === null ? [] : [code]);
}
function clear(from: KeyChoice, seat: KeySeat, codes: readonly string[]) {
  let keys = from;
  const lost: KeySeat[] = [];
  for (const code of codes) for (const r of rivals(keys, seat, code)) {
    keys = put(keys, r, codesOf(r.id, r.realm, keys).filter((c) => c !== code));
    lost.push(r);
  }
  return { keys, lost };
}
export function restore(from: KeyChoice, seat: KeySeat): { keys: KeyChoice; lost: KeySeat[] } {
  const codes = BY_ID.get(seat.id)![seat.realm]!.codes;
  return clear(put(from, seat, codes), seat, codes);
}
export const isChanged = (from: KeyChoice, { realm, id }: KeySeat): boolean => from[realm][id] !== undefined;
export const detailOf = ({ realm, id }: KeySeat): Use => BY_ID.get(id)![realm]!;

export function cleanKeys(raw: unknown): KeyChoice {
  const out = noChoice(), given = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<Realm, Record<string, unknown>>>;
  for (const r of REALMS) for (const a of ACTIONS) {
    const list = given[r]?.[a.id];
    if (a[r] && Array.isArray(list)) out[r][a.id] = [...new Set(list.filter((c): c is string => typeof c === 'string' && /^\w{1,24}$/.test(c) && c !== 'Escape'))].slice(0, SLOTS);
  }
  return out;
}
export function cleanGrasps(raw: unknown): GraspChoice {
  const out: GraspChoice = {}, given = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>;
  for (const a of ACTIONS) if (choice(a) && (given[a.id] === 'hold' || given[a.id] === 'toggle')) out[a.id] = given[a.id] as Grasp;
  return out;
}
