import { useEffect, useRef, useState } from 'react';
import { penAt } from '../../battle/ballistics.ts';
import type { TrialResult } from '../../battle/match/trial.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { Era } from '../../core/types/ids.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { Hangar } from '../../view/scenes/hangar.ts';
import { roundArt, storeArt, type ArtId } from '../../play/hud/pictures.ts';
import { named, small, t } from '../../words/index.ts';
import { Art } from '../deploy/Loads.tsx';
import { Field, Notch, Opt } from '../look/parts.tsx';

const STEEP_MM = 1500, LEAST_M = 100, STEP_M = 100, OFTEN = 0.2, MOSTLY = 0.6;
export const farthest = (era: Era): number => (era === 'ww2' ? 2000 : 3000);
const share = (f: number): string => { const g = t().garage, n = Math.round(f * 10); return n >= 10 ? g.everyTime : n <= 1 ? g.onceIn10 : g.timesIn10(n); };

export function Verdict({ hangar }: { hangar: Hangar }) {
  const g = t().garage, [r, setR] = useState<TrialResult | null>(null), aim = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { hits } = hangar, put = (x: number, y: number) => { if (aim.current) Object.assign(aim.current.style, { left: `${x * 100}vw`, top: `${y * 100}vh` }); };
    hits.onAim = put;
    hits.onResult = setR;
    hits.forget();
    put(hits.x, hits.y);
    return () => { hits.onAim = hits.onResult = null; };
  }, [hangar]);
  const through = r?.through ?? 0, word = !r ? g.noArmour : through >= 0.95 ? g.goesThrough : through <= 0.05 ? g.holds : g.goesThroughShare(share(through));
  const hurt = r?.parts.filter((p) => p.share >= OFTEN).slice(0, 3) ?? [], words = hurt.map((p) => small(named(p.name))).join(', ');
  return (
    <>
      <div className="aim" ref={aim}><svg viewBox="-50 -50 100 100"><g stroke="#0e1113" strokeWidth="9"><circle r="18" /><path d="M0-30v-14M0 30v14M-30 0h-14M30 0h14" /></g><g stroke="#fff" strokeWidth="4"><circle r="18" /><path d="M0-30v-14M0 30v14M-30 0h-14M30 0h14" /></g></svg></div>
      <div className="ver hold" role="status" style={{ borderColor: !r ? '#5a6164' : through >= 0.95 ? '#ff5a48' : through <= 0.05 ? '#3f86d0' : '#f59d42' }}>
        <b>{word}</b>
        {r && <p>{named(r.plate)}{r.effectiveMm > 0 && `, ${r.effectiveMm > STEEP_MM ? g.tooSteep : `${Math.round(r.effectiveMm)} mm`}`}</p>}
        {r && r.lost >= 0.05 && <p>{g.destroys(share(r.lost))}</p>}
        {hurt.length > 0 && <p>{hurt[0].share >= MOSTLY ? g.knocksOut : g.canKnockOut}: {words}</p>}
      </div>
    </>
  );
}
const STORES = new Set(['bombs', 'atgm', 'aam', 'nuke']);
function artOf(by: VehicleDef, s: ShellDef): ArtId {
  const w = by.weapons.find((x) => x.ammo.some((a) => a.shell.id === s.id))!;
  return by.kind === 'air' && (STORES.has(w.kind) || w.kind === 'rockets') ? storeArt(w, by.era) : roundArt(w, s);
}
export function Rounds({ by, list, value, dist, era, onRound, onDist }: { by: VehicleDef; list: readonly ShellDef[]; value: ShellDef; dist: number; era: Era; onRound: (s: ShellDef) => void; onDist: (m: number) => void }) {
  const g = t().garage, most = farthest(era), set = (m: number) => onDist(Math.max(LEAST_M, Math.min(most, Math.round(m / STEP_M) * STEP_M)));
  return (
    <div className="rds in2">
      <h2 className="sh">{g.round}</h2>
      <div className="rl scroll">{list.map((s) => <Opt key={s.id} k={`rd-${s.id}`} g="rd" on={s === value} label={`${named(s.name)}, ${s.type}`} onPick={() => onRound(s)}><Art id={artOf(by, s)} /><span>{named(s.name).replace(/^\d+ mm (?=.{4})/, '')}</span><b>{Math.round(penAt(s, dist))} mm</b></Opt>)}</div>
      <Field k="dist" still className="ds" label={g.distance} lr={(dir) => set(dist + dir * STEP_M)}>
        <h2 className="sh">{g.distance}<b>{dist} m</b></h2>
        <Notch at={(dist - LEAST_M) / (most - LEAST_M)} onSlide={(f) => set(LEAST_M + f * (most - LEAST_M))} />
      </Field>
    </div>
  );
}
