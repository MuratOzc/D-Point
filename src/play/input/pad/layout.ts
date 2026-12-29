import { ACTIONS, REALMS, assign, cleanKeys, codesOf, lend, noChoice, type ActionId, type Grasp, type GraspChoice, type KeyChoice, type KeySeat, type Realm } from '../keys.ts';
import { named } from '../../../words/index.ts';
import { signOf, wordOf } from './signs.ts';

export type PadKind = 'xbox' | 'ps';
/** In the order of the browser's standard mapping. */
export const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'] as const;
export const LAYER = BUTTONS.indexOf('LB'), MENU = BUTTONS.indexOf('Menu');
export const STICK = ['LsUp', 'LsDown', 'LsLeft', 'LsRight'] as const;
export const codeAt = (name: string, layer: boolean): string => `Pad${layer ? 2 : ''}${name}`;
const CODE = new RegExp(`^Pad2?(${[...BUTTONS.filter((b) => b !== 'LB'), ...STICK].join('|')})$`);

type Row = Partial<Record<ActionId, string>>;
const START: Record<Realm, Row> = {
  ground: {
    forward: 'PadLsUp', back: 'PadLsDown', left: 'PadLsLeft', right: 'PadLsRight', fire: 'PadRT', sight: 'PadLT', mg: 'PadRB', repair: 'PadA', smoke: 'PadB', range: 'PadX', switchWeapon: 'PadY',
    round1: 'PadUp', round2: 'PadRight', round3: 'PadDown', round4: 'PadLeft', scout: 'PadL3', magnify: 'PadR3',
    freeLook: 'Pad2LT', tow: 'Pad2A', artillery: 'Pad2X', thermal: 'Pad2Y', binoculars: 'Pad2R3', zeroUp: 'Pad2Up', zeroDown: 'Pad2Down', camNear: 'Pad2Up', camFar: 'Pad2Down', gearUp: 'Pad2Right', gearDown: 'Pad2Left',
  },
  air: {
    powerUp: 'PadLsUp', powerDown: 'PadLsDown', rollLeft: 'PadLsLeft', rollRight: 'PadLsRight', fire: 'PadRT', zoom: 'PadLT', drop: 'PadRB', flaps: 'PadA', flares: 'PadB', lock: 'PadX', switchWeapon: 'PadY',
    store1: 'PadUp', store2: 'PadRight', store3: 'PadDown', store4: 'PadLeft', follow: 'PadL3', cockpit: 'PadR3',
    freeLook: 'Pad2LT', landingGear: 'Pad2A', salvo: 'Pad2X', sight: 'Pad2Y', camNear: 'Pad2Up', camFar: 'Pad2Down', noseUp: 'Pad2LsUp', noseDown: 'Pad2LsDown', rudderLeft: 'Pad2LsLeft', rudderRight: 'Pad2LsRight',
  },
  common: { map: 'PadView', ping: 'Pad2RB', radio: 'Pad2B', scores: 'Pad2View', bail: 'Pad2L3', hideTips: 'Pad2Menu' },
};
const GRASP: GraspChoice = { sight: 'hold', map: 'toggle', binoculars: 'toggle', zoom: 'hold', freeLook: 'hold' };

export function padTable(choice: KeyChoice): KeyChoice {
  const out = noChoice();
  for (const r of REALMS) for (const a of ACTIONS) if (a[r]) out[r][a.id] = choice[r][a.id] ?? (START[r][a.id] ? [START[r][a.id]!] : []);
  return out;
}
function changes(table: KeyChoice): KeyChoice {
  const out = noChoice();
  for (const r of REALMS) for (const a of ACTIONS) if (a[r] && (table[r][a.id]?.[0] ?? '') !== (START[r][a.id] ?? '')) out[r][a.id] = table[r][a.id]!;
  return out;
}
export function assignPad(choice: KeyChoice, seat: KeySeat, code: string | null): { keys: KeyChoice; lost: KeySeat[] } {
  const { keys, lost } = assign(padTable(choice), seat, 0, code);
  return { keys: changes(keys), lost };
}
export const restorePad = (choice: KeyChoice, seat: KeySeat) => assignPad(choice, seat, START[seat.realm][seat.id] ?? null);
export function cleanPad(raw: unknown): KeyChoice {
  const out = cleanKeys(raw);
  for (const r of REALMS) for (const [id, codes] of Object.entries(out[r])) out[r][id as ActionId] = codes.filter((c) => CODE.test(c)).slice(0, 1);
  return out;
}

export const hand = {
  on: false,
  kind: 'xbox' as PadKind,
  keys: padTable(noChoice()),
  grasps: {} as GraspChoice,
  instead: { extinguish: 'repair', store5: 'switchWeapon' } as Partial<Record<ActionId, ActionId>>,
  has: (code: string) => code.startsWith('Pad'),
  graspOf(id: ActionId, start: Grasp): Grasp { return this.grasps[id] ?? GRASP[id] ?? start; },
  label(code: string): string { return layered(code, signOf); },
};
lend(hand);
const layered = (code: string, how: typeof signOf) => { const layer = code[3] === '2', name = code.slice(layer ? 4 : 3), it = how(name, hand.kind); return layer ? `${how('LB', hand.kind)}\u2009${it}` : it; };
export const padWords = (code: string): string => layered(code, wordOf).replace('\u2009', ' + ');
export function applyPad(choice: KeyChoice, grasps: GraspChoice): void { hand.keys = padTable(choice); hand.grasps = grasps; }

/** With the layer button held, a button without a second meaning keeps its first one. */
export function codeFor(name: string, layer: boolean, realm: 'ground' | 'air'): string {
  if (!layer) return codeAt(name, false);
  const code = codeAt(name, true), used = (r: Realm) => ACTIONS.some((a) => a[r] && codesOf(a.id, r, hand.keys).includes(code));
  return used(realm) || used('common') ? code : codeAt(name, false);
}
/** What a hint names: the key while the keys are used, the button while the controller is. */
export const either = (key: string, button: string): string => (hand.on ? signOf(button, hand.kind) : named(key));
