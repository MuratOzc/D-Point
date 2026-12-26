import { useEffect, useRef, type CSSProperties } from 'react';
import type { Climate, VehicleId } from '../../core/types/ids.ts';
import type { PlayerState, WorldState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { NUKE_KILLS, enlisted, fielded, getDef, nukeCarrier, startsForward } from '../../content/index.ts';
import { inOrder, landOf } from './order.ts';
import { needsStores, spawnCost } from '../../battle/match/index.ts';
import { REWARD } from '../../battle/match/consts.ts';
import { freeRoam, waitingPays } from '../../battle/match/size.ts';
import { keyLabel } from '../../play/input/keys.ts';
import { touching } from '../../play/input/touching.ts';
import { useArrows } from '../arrows.ts';
import { uiSound } from '../parts.tsx';
import { Silhouette } from '../Silhouette.tsx';

export const leastCost = (d: VehicleDef, me: PlayerState): number => spawnCost(d, d.kind === 'air' && !startsForward(d) ? { point: 'runway', stores: needsStores(d) ? 'full' : 'guns' } : { point: 0 }, me);
const killsFor = (points: number, list: VehicleDef[]) => {
  const ground = list.filter((d) => d.kind === 'ground'), mean = ground.reduce((n, d) => n + d.cost, 0) / ground.length;
  return Math.max(1, Math.ceil(points / (REWARD.kill[0] + REWARD.killCostShare * mean)));
};

export function VehicleStep({ me, world, climate, id, nuke, onPick, onNuke, onPeek }: { me: PlayerState; world: WorldState; climate: Climate; id: VehicleId; nuke: boolean; onPick: (id: VehicleId) => void; onNuke: () => void; onPeek: (id: VehicleId | null) => void }) {
  const box = useRef<HTMLDivElement>(null), list = inOrder(enlisted(world, me.team), !world.blocs), sp = Math.floor(me.sp), carrier = getDef(nukeCarrier(world, me.team)), roam = freeRoam(world), strike = me.nukeReady && !me.nukeUsed, air = list.filter((d) => d.kind === 'air');
  useArrows(box);
  useEffect(() => { if (touching.on) box.current?.querySelector('.on')?.scrollIntoView({ block: 'center' }); }, []);
  const row = (d: VehicleDef, i: number, all: VehicleDef[]) => {
    const cost = d.kind === 'air' ? leastCost(d, me) : d.cost, left = Math.ceil(cost - sp), on = !nuke && d.id === id, kills = killsFor(left, list);
    return (
      <button key={d.id} type="button" className={`car ${on ? 'on' : ''} ${left > 0 ? 'poor' : ''} ${i > 0 && !world.blocs && landOf(d) !== landOf(all[i - 1]) ? 'next-land' : ''}`} aria-pressed={on} title={left > 0 ? `${left} points short, about ${kills === 1 ? '1 kill' : `${kills} kills`}` : undefined}
        onMouseEnter={() => onPeek(d.id)} onMouseLeave={() => onPeek(null)} onFocus={(e) => { if (e.target.matches(':focus-visible')) onPeek(d.id); }} onBlur={() => onPeek(null)} onClick={() => { uiSound('select'); onPick(d.id); }}>
        <Silhouette def={getDef(fielded(d.id, climate))} /><span>{d.short}</span><b>{left > 0 ? <small>{left} short</small> : cost}</b>
      </button>
    );
  };
  return (
    <div className="cars" ref={box} style={{ '--n': list.length + (strike ? 6 : 3) } as CSSProperties}>
      {strike && (
        <button type="button" className={`strike ${nuke ? 'on' : ''}`} aria-pressed={nuke} title={`Your ${NUKE_KILLS} kills earned one flight in a ${carrier.short}. Reach the battle, press ${keyLabel('drop', 'air')}, and the match is won.`} onClick={() => { uiSound('select'); onNuke(); }}>
          <b>Nuclear strike</b><span>One flight in a {carrier.short}. Drop it and the match is won.</span>
        </button>
      )}
      {list.filter((d) => d.kind === 'ground').map(row)}
      {air.length > 0 && <p className="cars-air">{roam ? 'Aircraft' : me.sorties > 0 ? `Aircraft, dearer now: ${me.sorties} flown` : waitingPays(world) ? 'Aircraft, for points from kills and sites' : 'Aircraft, for points from kills and sites only'}</p>}
      {air.map(row)}
    </div>
  );
}
