import './setup.css';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Era, MapId } from '../../core/types/ids.ts';
import { fielded, getDef, isSled, roster } from '../../content/index.ts';
import { MAPS, mapInfo } from '../../world/maps/list.ts';
import { SIDE_MAX } from '../../battle/match/size.ts';
import { spendTap } from '../../play/touch/tap.ts';
import { useArrows } from '../arrows.ts';
import { mapPicture } from './Maps.tsx';
import { Head, OneOf, uiSound } from '../parts.tsx';
import { Silhouette } from '../Silhouette.tsx';
import { ERA_NAME, ERA_NOTE } from '../words.ts';

export type Kind = Era | 'sleds';
export const SLED_MAP: MapId = 'snow';
const KINDS: { id: Kind; name: string; note: string }[] = [
  { id: 'ww2', name: ERA_NAME.ww2, note: ERA_NOTE.ww2 }, { id: 'modern', name: ERA_NAME.modern, note: ERA_NOTE.modern }, { id: 'sleds', name: 'Sleds only', note: 'Everybody drives a propeller sled, the bots too.' },
];
function shapes(kind: Kind, map: MapId | null) {
  if (kind !== 'sleds') return roster(kind).filter((d) => d.kind === 'ground' && !isSled(d)).slice(0, 2);
  const { climate } = mapInfo(map ?? SLED_MAP);
  return roster('ww2').filter(isSled).slice(0, 2).map((d) => getDef(fielded(d.id, climate)));
}
export function KindPick({ value, map, onChange }: { value: Kind; map: MapId | null; onChange: (k: Kind) => void }) {
  return (
    <fieldset className="kinds">
      <legend className="sr">Kind of battle</legend>
      {KINDS.map((k) => (
        <label key={k.id} title={k.note} className={k.id === value ? 'on' : ''}>
          <input type="radio" name="kind" checked={k.id === value} onChange={() => { uiSound('tab'); onChange(k.id); }} />
          <b>{k.name}</b>
          <span className="kind-row">{shapes(k.id, map).map((d) => <Silhouette key={d.id} def={d} />)}</span>
        </label>
      ))}
    </fieldset>
  );
}
const SIZES = [{ name: 'Alone', own: 1, foes: 0 }, { name: 'Duel', own: 1, foes: 1 }, { name: 'Squad', own: 4, foes: 4 }, { name: 'Normal', own: 10, foes: 10 }, { name: 'Chaos', own: SIDE_MAX, foes: SIDE_MAX }];
export function SizePick({ own, foes, onChange }: { own: number; foes: number; onChange: (size: { own: number; foes: number }) => void }) {
  const id = useId(), roam = 'Free roam, every vehicle is free', big = '32 against 32, for a fast computer', said = foes ? `${own} against ${foes}${own + foes > 40 ? ', for a fast computer' : ''}` : roam;
  return (
    <fieldset className="choice">
      <legend>Size</legend>
      <div className="choice-row">{SIZES.map((s) => {
        const on = s.own === own && s.foes === foes;
        return <label key={s.name} className={on ? 'on' : ''}><input type="radio" name={id} checked={on} onChange={() => { uiSound('tab'); onChange({ own: s.own, foes: s.foes }); }} /><span>{s.name}</span></label>;
      })}</div>
      <OneOf of={[roam, big]} show={said} />
    </fieldset>
  );
}
export function More({ line, title, children }: { line: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLElement>(null), opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const stop = new AbortController(), o = { signal: stop.signal, capture: true }, shut = () => { uiSound('back'); setOpen(false); opener.current?.focus(); };
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); shut(); } }, o);
    addEventListener('pointerdown', (e) => { if (!box.current?.contains(e.target as Node) && !opener.current?.contains(e.target as Node)) { spendTap(); shut(); } }, o);
    box.current?.querySelector('input')?.focus();
    return () => stop.abort();
  }, [open]);
  const toggle = () => { uiSound(open ? 'back' : 'tab'); setOpen(!open); };
  return (
    <>
      <button type="button" className="more-line" ref={opener} aria-expanded={open} onMouseEnter={() => uiSound('hover')} onClick={toggle}><b>More options</b>{line}</button>
      {open && <section className="float extras" ref={box} aria-label={title}><header><h2>{title}</h2><button type="button" className="done" onClick={toggle}>Done</button></header>{children}</section>}
    </>
  );
}
export function Tally({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="tally">
      <span className="slider-head"><span>{label}</span><output>{value}</output></span>
      <span className="tally-row">
        {Array.from({ length: max }, (_, i) => <i key={i} className={i < value ? 'on' : ''} />)}
        <input type="range" aria-label={label} min={min} max={max} step={1} value={value} onChange={(e) => { uiSound('tick'); onChange(Number(e.target.value)); }} />
      </span>
    </label>
  );
}
const ANY = { name: 'Changing maps', blurb: 'A new map every battle. The players vote for it.' };
export function Setup({ title, map, changing, onMap, onBack, children }: { title: string; map: MapId | null; changing?: boolean; onMap: (id: MapId | null) => void; onBack: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), list = [...(changing ? [{ id: null, ...ANY }] : []), ...MAPS], now = map ? mapInfo(map) : ANY;
  useArrows(box);
  return (
    <main className="split setup">
      <div className="split-side">
        <Head title={title} onBack={onBack} />
        <div className="words maps" ref={box} role="group" aria-label="Map">{list.map((m) => <button key={m.name} type="button" className={m.id === map ? 'on' : ''} aria-pressed={m.id === map} onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('select'); onMap(m.id); }}>{m.name}</button>)}</div>
      </div>
      <div className="setup-main">
        <div className={`setup-map ${map ? '' : 'fan'}`}>
          {map ? <i key={map} style={mapPicture(map)} /> : MAPS.map((m) => <i key={m.id} style={mapPicture(m.id)} />)}
          <div><h2>{now.name}</h2><OneOf of={list.map((m) => m.blurb)} show={now.blurb} /></div>
        </div>
        {children}
      </div>
    </main>
  );
}
