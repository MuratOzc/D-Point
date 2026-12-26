import { useLayoutEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { rackFill, racksOf, type Mix } from '../../battle/ammo.ts';
import type { Game } from '../../play/Game.ts';
import { apart } from './apart.ts';

export function Callouts({ game, def, mix }: { game: Game; def: GroundDef; mix: Mix }) {
  const box = useRef<HTMLDivElement>(null), racks = racksOf(def), fill = rackFill(def, mix);
  useLayoutEffect(() => {
    const el = box.current!, v = new Vector3(), tags = [...el.querySelectorAll<HTMLElement>('.tag')];
    game.muster.onPose = (cam) => {
      const view = game.muster.racks;
      if (!view || view.racks.length !== tags.length) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), at = tags.map((_, i) => { view.top(i, v).project(cam); return { left: (v.x * 0.5 + 0.5) * innerWidth, top: (0.5 - v.y * 0.5) * innerHeight - 1.4 * rem }; });
      apart(at, 4.6 * rem).forEach((p, i) => { tags[i].style.transform = `translate(${p.left}px, ${p.top}px) translate(-50%, -50%)`; });
      el.style.opacity = '1';
    };
    return () => { game.muster.onPose = null; };
  }, [game, def]);
  return <div className="tags" ref={box} aria-hidden="true">{racks.map((r, i) => <p key={r.index} className={`tag tag-${r.risk} ${fill[i] ? '' : 'dry'}`}>{fill[i]}<small> of {r.def.rounds}</small></p>)}</div>;
}
