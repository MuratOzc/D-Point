import { useEffect, useState } from 'react';
import type { Game } from '../../play/Game.ts';
import { ACTIONS, codesOf, type KeyChoice, type Realm } from '../../play/input/keys.ts';
import { codeAt, hand, padTable } from '../../play/input/pad/layout.ts';
import { loadSigns } from '../../play/input/pad/signs.ts';
import { RowSlide, RowSwitch } from '../look/rows.tsx';
import { useStore } from '../parts.tsx';
import type { Tab } from './Keys.tsx';
import { pct, times, useSettings } from './Settings.tsx';
import { SHORT } from './short.ts';
import './controller.css';

const LEFT = ['LT', 'LB', 'Ls', 'L3', 'Up', 'Left', 'Right', 'Down', 'View'], RIGHT = ['RT', 'RB', 'Y', 'X', 'B', 'A', 'Rs', 'R3', 'Menu'];

function meaning(table: KeyChoice, tab: Tab, name: string, layer: boolean): string {
  const realm: Realm = tab === 'rotor' || tab === 'air' ? 'air' : 'ground', codes = name === 'Ls' ? ['LsUp', 'LsDown', 'LsLeft', 'LsRight'].map((n) => codeAt(n, layer)) : [codeAt(name, layer)];
  const all = ACTIONS.filter((a) => (a[realm] || a.common) && codesOf(a.id, a[realm] ? realm : 'common', table).some((c) => codes.includes(c)));
  const said = all.map((a) => { const s = SHORT[a.id]; return a.air && a.air.rotor === null && tab === 'rotor' ? '' : typeof s === 'string' ? s : s?.[tab === 'rotor' ? 1 : 0] ?? ''; });
  return [...new Set(said.filter(Boolean))].map((t, i) => (i ? t[0]!.toLowerCase() + t.slice(1) : t)).join(', ');
}
function Row({ table, tab, name }: { table: KeyChoice; tab: Tab; name: string }) {
  const first = name === 'LB' ? 'Hold for the second line' : name === 'Rs' ? 'Aim' : name === 'Menu' ? 'Menu' : meaning(table, tab, name, false), second = name === 'LB' || name === 'Rs' ? '' : meaning(table, tab, name, true);
  return <li><kbd>{hand.label(codeAt(name, false))}</kbd><span>{first || '–'}{second && <small>{second}</small>}</span></li>;
}
export function PadPicture({ tab }: { tab: Tab }) {
  const table = padTable(useStore().settings.padKeys), side = (names: readonly string[]) => <ul>{names.map((n) => <Row key={n} table={table} tab={tab} name={n} />)}</ul>;
  return (
    <div className="pad-picture">
      {side(LEFT)}
      <svg viewBox="0 0 320 240" aria-hidden="true">
        <path className="lever" d="M66 44c4-22 14-30 30-30h16c6 0 8 6 8 14v14zM254 44c-4-22-14-30-30-30h-16c-6 0-8 6-8 14v14z" />
        <path className="shell" d="M62 44C90 34 108 38 122 46H198C212 38 230 34 258 44 280 54 296 100 304 158 308 192 300 218 280 220 258 222 244 176 222 166H98C76 176 62 222 40 220 20 218 12 192 16 158 24 100 40 54 62 44Z" />
        <circle cx="86" cy="86" r="20" /><circle cx="86" cy="86" r="12" />
        <path d="M112 118h14v14h14v14h-14v14h-14v-14H98v-14h14z" />
        <circle cx="198" cy="136" r="20" /><circle cx="198" cy="136" r="12" />
        <circle className="knob" cx="236" cy="66" r="8.500" /><circle className="knob" cx="236" cy="106" r="8.500" /><circle className="knob" cx="216" cy="86" r="8.500" /><circle className="knob" cx="256" cy="86" r="8.500" />
        <rect className="knob" x="134" y="80" width="14" height="8" rx="4" /><rect className="knob" x="172" y="80" width="14" height="8" rx="4" />
      </svg>
      {side(RIGHT)}
    </div>
  );
}
export function ControllerPage({ game }: { game: Game }) {
  const { s, set } = useSettings(game), { pad } = useStore(), [, drawn] = useState(false);
  useEffect(() => loadSigns(() => drawn(true)), []);
  return (
    <div className="form">
      <RowSlide k="psens" label="Sensitivity" value={s.padSensitivity} min={0.2} max={3} step={0.05} show={times} onChange={(v) => set({ padSensitivity: v })} />
      <RowSlide k="psight" label="Sensitivity in the sight" value={s.padSightSensitivity} min={0.2} max={3} step={0.05} show={times} onChange={(v) => set({ padSightSensitivity: v })} />
      <RowSlide k="rumble" label="Vibration" value={s.rumble} min={0} max={1} step={0.1} show={(v) => (v ? pct(v) : 'Off')} onChange={(v) => set({ rumble: v })} />
      <RowSwitch k="pinvert" label="Invert when aiming" value={s.padInvert} onChange={(v) => set({ padInvert: v })} />
      <RowSwitch k="ppitch" label="Invert pitch when flying" value={s.padInvertPitch} onChange={(v) => set({ padInvertPitch: v })} />
      <PadPicture tab="ground" />
      <p className="readout">{pad ? 'Tanks, Aircraft and Helicopters above show and change the buttons.' : 'Connect a controller and press any button to use it.'}</p>
    </div>
  );
}
