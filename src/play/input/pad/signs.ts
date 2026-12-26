import type { PadKind } from './layout.ts';

export const SIGNS = [
  'A', 'B', 'X', 'Y', 'cross', 'circle', 'square', 'triangle', 'LB', 'RB', 'LT', 'RT', 'L1', 'R1', 'L2', 'R2', 'L3', 'R3', 'view', 'menu', 'create', 'options',
  'Up', 'Down', 'Left', 'Right', 'Ls', 'LsUp', 'LsDown', 'LsLeft', 'LsRight', 'Rs',
] as const;
export type Sign = (typeof SIGNS)[number];
export const FIRST = 0xe900;

const PS: Partial<Record<string, Sign>> = { A: 'cross', B: 'circle', X: 'square', Y: 'triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', View: 'create', Menu: 'options' };
const XBOX: Partial<Record<string, Sign>> = { View: 'view', Menu: 'menu' };
const IN_WORDS: Record<PadKind, Record<string, string>> = {
  xbox: { Up: 'D-pad up', Down: 'D-pad down', Left: 'D-pad left', Right: 'D-pad right', Ls: 'Left stick', LsUp: 'Left stick up', LsDown: 'Left stick down', LsLeft: 'Left stick left', LsRight: 'Left stick right', Rs: 'Right stick' },
  ps: { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', View: 'Create', Menu: 'Options' },
};
export const isSign = (text: string): boolean => text.charCodeAt(0) >= FIRST && text.charCodeAt(0) < FIRST + SIGNS.length;
const drawn = (name: string, kind: PadKind) => String.fromCharCode(FIRST + SIGNS.indexOf((kind === 'ps' ? PS : XBOX)[name] ?? (name as Sign)));
const said = (name: string, kind: PadKind) => IN_WORDS[kind][name] ?? IN_WORDS.xbox[name] ?? name;

let ready = false;
/** Text drawn before the font is here would be kept as an empty box. */
export function loadSigns(done: () => void): void {
  if (ready) return;
  document.fonts?.load("16px 'HD Signs'", String.fromCharCode(FIRST)).then((f) => { ready = f.length > 0; done(); }, () => {});
}
export const signOf = (name: string, kind: PadKind): string => (ready ? drawn(name, kind) : said(name, kind));
export const wordOf = said;
