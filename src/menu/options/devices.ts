import type { Game } from '../../play/Game.ts';
import { assign, codeLabel, graspOf, isChanged, noChoice, restore, type ActionId, type Grasp, type KeyChoice, type KeySeat, type Realm } from '../../play/input/keys.ts';
import { choosing } from '../../play/input/pad/Pad.ts';
import { assignPad, hand, padTable, padWords, restorePad } from '../../play/input/pad/layout.ts';
import type { Settings } from '../../play/store.ts';
import type { Noun } from '../../words/en/options.ts';
import { named, t } from '../../words/index.ts';

type Tab = Realm | 'rotor';
type Changed = { keys: KeyChoice; lost: KeySeat[] };
/** What the page of keys and the page of buttons do differently. `saved` is what the player has changed, `table` what counts now. */
export interface Device {
  noun: Noun; slots: number; saved: KeyChoice; table: KeyChoice; untouched: boolean;
  hint(tab: Tab): string; asks: string; warn(code: string): string;
  mine(code: string): boolean; label(code: string): string; words(code: string): string;
  assign(seat: KeySeat, slot: number, code: string | null): Changed; restore(seat: KeySeat): Changed; changed(seat: KeySeat): boolean;
  save(keys: KeyChoice): void; clear(): void; graspOf(id: ActionId): Grasp; grasp(id: ActionId, how: Grasp): void; waiting(on: boolean): void;
}
const keyName = (code: string) => named(codeLabel(code));
const inParts = (text: string, by: string) => text.split(by).map(named).join(by);
const padName = (code: string) => inParts(hand.label(code), '\u2009');
const isKey = (code: string) => !hand.has(code);
const plain = (keys: KeyChoice, grasps: object) => Object.values(keys).every((r) => !Object.keys(r).length) && !Object.keys(grasps).length;

export const keyboard = (game: Game, s: Settings): Device => {
  const k = t().options.keys;
  return {
    noun: 'key', slots: 2, saved: s.keys, table: s.keys, untouched: plain(s.keys, s.grasps),
    hint: (tab) => (tab === 'rotor' ? k.hintKeyRotor : k.hintKey),
    asks: k.asksKey,
    warn: (code) => (code.startsWith('Control') ? k.warnCtrl : ''),
    mine: isKey, label: keyName, words: keyName,
    assign: (seat, slot, code) => assign(s.keys, seat, slot, code), restore: (seat) => restore(s.keys, seat), changed: (seat) => isChanged(s.keys, seat),
    save: (keys) => { game.setSettings({ keys }); }, clear: () => { game.setSettings({ keys: noChoice(), grasps: {} }); },
    graspOf: (id) => graspOf(id, true), grasp: (id, how) => { game.setSettings({ grasps: { ...s.grasps, [id]: how } }); }, waiting: () => {},
  };
};
export const controller = (game: Game, s: Settings): Device => {
  const k = t().options.keys;
  return {
    noun: 'button', slots: 1, saved: s.padKeys, table: padTable(s.padKeys), untouched: plain(s.padKeys, s.padGrasps),
    hint: (tab) => (tab === 'rotor' ? k.hintPadRotor : k.hintPad(padName('PadLB'))),
    asks: k.asksPad(padName('PadLB'), padName('PadMenu')),
    warn: () => '', mine: hand.has, label: padName, words: (code) => inParts(padWords(code), ' + '),
    assign: (seat, _, code) => assignPad(s.padKeys, seat, code), restore: (seat) => restorePad(s.padKeys, seat), changed: (seat) => isChanged(s.padKeys, seat),
    save: (padKeys) => { game.setSettings({ padKeys }); }, clear: () => { game.setSettings({ padKeys: noChoice(), padGrasps: {} }); },
    graspOf: (id) => hand.graspOf(id, 'hold'), grasp: (id, how) => { game.setSettings({ padGrasps: { ...s.padGrasps, [id]: how } }); }, waiting: (on) => { choosing.on = on; },
  };
};
