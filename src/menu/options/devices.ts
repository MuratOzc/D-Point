import type { Game } from '../../play/Game.ts';
import { assign, codeLabel, graspOf, isChanged, noChoice, restore, type ActionId, type Grasp, type KeyChoice, type KeySeat, type Realm } from '../../play/input/keys.ts';
import { choosing } from '../../play/input/pad/Pad.ts';
import { assignPad, hand, padTable, padWords, restorePad } from '../../play/input/pad/layout.ts';
import type { Settings } from '../../play/store.ts';

type Tab = Realm | 'rotor';
type Changed = { keys: KeyChoice; lost: KeySeat[] };
/** What the page of keys and the page of buttons do differently. `saved` is what the player has changed, `table` what counts now. */
export interface Device {
  noun: string; slots: number; saved: KeyChoice; table: KeyChoice; untouched: boolean;
  hint(tab: Tab): string; asks: string; warn(code: string): string;
  mine(code: string): boolean; label(code: string): string; words(code: string): string;
  assign(seat: KeySeat, slot: number, code: string | null): Changed; restore(seat: KeySeat): Changed; changed(seat: KeySeat): boolean;
  save(keys: KeyChoice): void; clear(): void; graspOf(id: ActionId): Grasp; grasp(id: ActionId, how: Grasp): void; waiting(on: boolean): void;
}
const isKey = (code: string) => !hand.has(code);
const plain = (keys: KeyChoice, grasps: object) => Object.values(keys).every((r) => !Object.keys(r).length) && !Object.keys(grasps).length;

export const keyboard = (game: Game, s: Settings): Device => ({
  noun: 'key', slots: 2, saved: s.keys, table: s.keys, untouched: plain(s.keys, s.grasps),
  hint: (tab) => (tab === 'rotor' ? 'The mouse points the nose: down to fly ahead, up to brake. The keys are the same ones as in aircraft, so a change counts for both.' : 'Choose a key to change it. Esc always opens and closes the menu.'),
  asks: 'Press a key or a mouse button, or turn the wheel. Shift, Alt and Ctrl count on their own. Esc keeps it as it was.',
  warn: (code) => (code.startsWith('Control') ? ' Careful: outside full screen the browser closes the page on Ctrl and W.' : ''),
  mine: isKey, label: codeLabel, words: codeLabel,
  assign: (seat, slot, code) => assign(s.keys, seat, slot, code), restore: (seat) => restore(s.keys, seat), changed: (seat) => isChanged(s.keys, seat),
  save: (keys) => { game.setSettings({ keys }); }, clear: () => { game.setSettings({ keys: noChoice(), grasps: {} }); },
  graspOf: (id) => graspOf(id, true), grasp: (id, how) => { game.setSettings({ grasps: { ...s.grasps, [id]: how } }); }, waiting: () => {},
});
export const controller = (game: Game, s: Settings): Device => ({
  noun: 'button', slots: 1, saved: s.padKeys, table: padTable(s.padKeys), untouched: plain(s.padKeys, s.padGrasps),
  hint: (tab) => (tab === 'rotor' ? 'The right stick points the nose. The buttons are the same ones as in aircraft, so a change counts for both.' : `Hold ${hand.label('PadLB')} for the second meaning of a button. The right stick always aims.`),
  asks: `Press a button or push the left stick, alone or with ${hand.label('PadLB')} held. ${hand.label('PadMenu')} keeps it as it was.`,
  warn: () => '', mine: hand.has, label: hand.label, words: padWords,
  assign: (seat, _, code) => assignPad(s.padKeys, seat, code), restore: (seat) => restorePad(s.padKeys, seat), changed: (seat) => isChanged(s.padKeys, seat),
  save: (padKeys) => { game.setSettings({ padKeys }); }, clear: () => { game.setSettings({ padKeys: noChoice(), padGrasps: {} }); },
  graspOf: (id) => hand.graspOf(id, 'hold'), grasp: (id, how) => { game.setSettings({ padGrasps: { ...s.padGrasps, [id]: how } }); }, waiting: (on) => { choosing.on = on; },
});
