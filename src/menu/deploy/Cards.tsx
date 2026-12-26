import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import type { Game } from '../../play/Game.ts';
import type { AnchorId } from '../../view/scenes/anchors.ts';
import { uiSound } from '../parts.tsx';
import { assign, onEdge, type Box, type Spot } from './corners.ts';

export interface Card { id: AnchorId; name: string; value: string; sub: string; warn: boolean; seen: boolean; key: number; media: ReactNode; }
export const CARD = { w: 22, h: 6.9, inset: 2.1, most: 74 };

const Pencil = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 21l1.2-5L15.800 4.400l3.800 3.800L8 19.800zM17.200 3l1.300-1.300a1.500 1.500 0 0 1 2.100 0l1.700 1.700a1.500 1.500 0 0 1 0 2.100L21 6.800z" fill="currentColor" /></svg>;
const State = ({ warn, seen }: { warn: boolean; seen: boolean }) => (warn
  ? <svg className="state" viewBox="0 0 22 20" aria-hidden="true"><path d="M11 0L22 20H0Z" fill="var(--signal)" /><path d="M11 6.500v6.500M11 15v2.600" stroke="var(--ink)" strokeWidth="2.600" /></svg>
  : <svg className="state" viewBox="0 0 20 20" aria-hidden="true">{seen ? <path d="M3 10l5 6L17 4" fill="none" stroke="var(--dim)" strokeWidth="3" /> : <circle cx="10" cy="10" r="7.200" fill="none" stroke="var(--signal)" strokeWidth="4" />}</svg>);

export function Cards({ game, cards, stage, taken, onOpen }: { game: Game; cards: Card[]; stage: () => Box; taken: boolean; onOpen: (id: AnchorId) => void }) {
  const box = useRef<HTMLDivElement>(null), scene = useRef(stage);
  scene.current = stage;
  useLayoutEffect(() => {
    const el = box.current!, all = <T extends Element>(s: string) => [...el.querySelectorAll<T>(s)], notes = all<HTMLElement>('.card'), dots = all<HTMLElement>('.dot'), lines = all<SVGGElement>('.cord'), ids = notes.map((n) => n.dataset.id as AnchorId);
    const v = new Vector3();
    let places: number[] | null = null, bad = 0, before = 0;
    const place = (cam: PerspectiveCamera) => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), s = scene.current(), wide = Math.min(s.w, CARD.most * rem), left = s.x + (s.w - wide) / 2, i = CARD.inset * rem, w = CARD.w * rem, h = CARD.h * rem;
      const corners: Box[] = [[left + i, s.y + i], [left + wide - i - w, s.y + i], [left + i, s.y + s.h - i - h], [left + wide - i - w, s.y + s.h - i - h]].map(([x, y]) => ({ x: x, y: y, w, h }));
      const at: (Spot & { shown: boolean })[] = ids.map((id) => {
        const facing = game.muster.anchor(id, cam, v);
        v.project(cam);
        const x = (v.x * 0.5 + 0.5) * innerWidth, y = (0.5 - v.y * 0.5) * innerHeight;
        return { x, y, shown: facing && v.z < 1 && x > s.x && x < s.x + s.w && y > s.y && y < s.y + s.h };
      });
      const free = taken ? [1, 2, 3] : [0, 1, 2, 3], best = assign(at, corners, free), now = performance.now();
      if (!best.places.length) return;
      if (!places) places = best.places;
      else if (!game.muster.turning && best.cost + 400 < assign(at, corners, free, places).cost) { bad += now - before; if (bad > 450) { places = best.places; bad = 0; el.classList.add('moves'); } } else bad = 0;
      before = now;
      places.forEach((corner, n) => {
        const c = corners[corner]!, p = at[n]!, from = onEdge(c, p);
        notes[n]!.style.transform = `translate(${c.x}px, ${c.y}px)`;
        notes[n].dataset.corner = String(corner);
        dots[n].style.transform = `translate(${p.x}px, ${p.y}px)`;
        for (const e of [dots[n], lines[n]]) e.classList.toggle('gone', !p.shown);
        for (const l of lines[n].children) for (const [k, q] of [['x1', from.x], ['y1', from.y], ['x2', p.x], ['y2', p.y]] as const) l.setAttribute(k, String(q));
      });
      el.style.opacity = '1';
    };
    game.muster.onPose = place;
    return () => { game.muster.onPose = null; };
  }, [game, taken, cards.map((c) => c.id).join()]);
  const heat = (id: AnchorId, on: boolean) => { for (const e of box.current!.querySelectorAll(`[data-id="${id}"]`)) e.classList.toggle('hot', on); if (on) uiSound('hover'); };
  const lit = (id: AnchorId) => ({ onMouseEnter: () => heat(id, true), onMouseLeave: () => heat(id, false), onFocus: () => heat(id, true), onBlur: () => heat(id, false), onClick: () => { uiSound('tab'); onOpen(id); } });
  return (
    <div className="cards" ref={box}>
      <svg>{cards.map((c) => <g key={c.id} className="cord" data-id={c.id}><line /><line /></g>)}</svg>
      {cards.map((c) => <button key={c.id} type="button" tabIndex={-1} aria-hidden="true" className={`dot ${c.seen ? '' : 'new'}`} data-id={c.id} {...lit(c.id)}><i /></button>)}
      {cards.map((c) => (
        <button key={c.id} type="button" className={`card ${c.media ? '' : 'bare'}`} data-id={c.id} aria-keyshortcuts={String(c.key)} title={`${c.key} on the keyboard`} {...lit(c.id)}>
          <span className="card-text"><b>{c.name}: <em>{c.value}</em></b>{c.id === 'load' && c.media}<small className={c.warn ? 'warn' : ''}><State warn={c.warn} seen={c.seen} />{c.sub}</small></span>
          {c.id !== 'load' && c.media}
          <span className="change"><Pencil />Change</span>
        </button>
      ))}
    </div>
  );
}
