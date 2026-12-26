import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { PlayerState, VehicleState, WorldState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { shown } from '../../play/store.ts';
import type { OfferWire } from '../../net/protocol.ts';
import type { NetSession } from '../../net/client.ts';
import { MapSheet } from '../battle/DeployMap.tsx';
import { useArrows } from '../arrows.ts';
import { Btn, Mark, uiSound } from '../parts.tsx';
import { Silhouette } from '../Silhouette.tsx';
import { apart } from './apart.ts';

const NAMED = 2, AT_SITE_M = 90, MARK_REM = 1.8;
const metres = (m: number) => (m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);
export function condition(v: VehicleState, def: VehicleDef): { tone: 'fine' | 'worn' | 'bad'; text: string } {
  const out = [...def.modules.flatMap((m, i) => (v.modules[i].hp <= 0 ? [`${m.name} broken`] : [])), ...def.crew.flatMap((c, i) => (v.crew[i].hp <= 0 ? [`${c.name} out`] : []))].map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t));
  if (v.fire > 0) return { tone: 'bad', text: ['On fire', ...out.slice(0, 1)].join(', ') };
  if (out.length) return { tone: 'bad', text: `${out.slice(0, NAMED).join(', ')}${out.length > NAMED ? `, ${out.length - NAMED} more` : ''}` };
  return [...v.modules, ...v.crew].some((p) => p.hp < p.max * 0.95) ? { tone: 'worn', text: 'Damaged, everything works' } : { tone: 'fine', text: 'Undamaged' };
}
export function doing(v: VehicleState, def: VehicleDef, o: OfferWire, w: Pick<WorldState, 'zones'>, ground: number): string {
  const off = (z: { x: number; z: number }) => Math.hypot(z.x - v.pos.x, z.z - v.pos.z), near = w.zones.reduce((a, b) => (off(b) < off(a) ? b : a)), goal = w.zones.find((z) => z.id === o.site) ?? near;
  const at = off(near) < AT_SITE_M ? `at ${near.id}` : `${metres(off(near))} from ${near.id}`;
  const high = def.kind === 'air' && !v.grounded ? `${metres(v.pos.y - ground)} up` : at;
  switch (o.task) {
    case 'fight': return `In a fight, ${high}`;
    case 'attack': return off(goal) < AT_SITE_M ? `Taking ${goal.id}` : `Heading for ${goal.id}, ${metres(off(goal))} to go`;
    case 'hold': return off(goal) < AT_SITE_M ? `Holding ${goal.id}` : `Guarding ${goal.id}, ${metres(off(goal))} away`;
    case 'repair': return `Repairing, ${at}`;
    case 'resupply': return `Fetching ammunition, ${at}`;
    case 'patrol': return `On patrol, ${high}`;
    case 'strike': return `Hunting tanks, ${high}`;
    case 'home': return 'Flying home';
  }
}
function useSlots(ids: number[]) {
  const slots = useRef<(number | null)[]>([]), now = slots.current.map((id) => (id !== null && ids.includes(id) ? id : null));
  for (const id of ids) if (!now.includes(id)) { const free = now.indexOf(null); if (free < 0) now.push(id); else now[free] = id; }
  return (slots.current = now);
}
export function TakeOver({ game, session, me, offers, go, foot, editor, onNew }: { game: Game; session: NetSession; me: PlayerState; offers: OfferWire[]; go: RefObject<(() => void) | null>; foot: ReactNode; editor: ReactNode; onNew: () => void }) {
  const [pick, setPick] = useState<number | null>(null), [over, setOver] = useState<number | null>(null), [error, setError] = useState<string | null>(null), box = useRef<HTMLUListElement>(null), w = session.world;
  const known = offers.flatMap((o) => { const v = w.vehicles.get(o.id); return v?.alive ? [{ o, v, def: getDef(v.defId) }] : []; }), slots = useSlots(known.map((k) => k.v.id)), first = known[0]?.v.id, chosen = known.find((k) => k.v.id === pick);
  useArrows(box);
  useEffect(() => { if (pick === null && first !== undefined) setPick(first); }, [pick, first]);
  useLayoutEffect(() => { if (chosen) game.muster.follow(chosen.v); });
  const choose = (id: number) => { uiSound('select'); setError(null); setPick(id); };
  go.current = chosen ? () => { const e = game.takeOver(chosen.v.id); setError(e); if (e) uiSound('error'); } : null;
  const why = error ?? (pick !== null && !chosen ? 'This one has just been lost. Choose another' : session.refused);
  return (
    <>
      <section className="garage" aria-label="Take over a vehicle">
        <h1>Take over a vehicle</h1>
        <ul className="takes" ref={box} style={{ '--n': slots.length } as CSSProperties}>{slots.map((id, i) => {
          const k = known.find((x) => x.v.id === id);
          if (!k) return <li key={`gone ${i}`} />;
          const { o, v, def } = k, c = condition(v, def);
          return (
            <li key={v.id}>
              <button type="button" data-id={v.id} className={`${pick === v.id ? 'on' : ''} ${over === v.id ? 'over' : ''}`} aria-pressed={pick === v.id} onMouseEnter={() => setOver(v.id)} onMouseLeave={() => setOver(null)} onClick={() => choose(v.id)}>
                <Silhouette def={def} /><span>{def.short}</span><b>{def.kind === 'air' && o.fuel !== undefined ? `Fuel ${Math.round(o.fuel * 100)} %` : o.rounds === 1 ? '1 round' : `${o.rounds} rounds`}</b><em className={c.tone}>{c.text}</em>
              </button>
            </li>
          );
        })}</ul>
        {!known.length && <p className="note">Every bot of your side is out of its vehicle right now. New ones come within seconds.</p>}
        {foot}
      </section>
      {editor || (
        <div className="editor take-map">
          <MapSheet game={game} session={session} team={me.team}>{(at) => {
            const own = known.map(({ v }) => at(v.pos.x, v.pos.z)), free = apart(own, MARK_REM * parseFloat(getComputedStyle(document.documentElement).fontSize));
            return (
              <>
                {free.map((b, i) => { const a = own[i], x = b.left - a.left, y = b.top - a.top; return Math.hypot(x, y) > 4 && <i key={known[i].v.id} className="take-line" style={{ ...a, width: Math.hypot(x, y), transform: `rotate(${Math.atan2(y, x)}rad)` }} />; })}
                {known.map(({ v, def }, i) => <button key={v.id} type="button" className={`take-pt ${me.team} ${pick === v.id ? 'on' : ''} ${over === v.id ? 'over' : ''}`} style={free[i]} aria-label={`${def.name} of ${shown(v.name)}`} onMouseEnter={() => setOver(v.id)} onMouseLeave={() => setOver(null)} onClick={() => choose(v.id)}><Mark cls={def.cls} /></button>)}
              </>
            );
          }}</MapSheet>
        </div>
      )}
      <footer className="launch">
        {chosen && <div><h2>{chosen.def.name}</h2><p>{shown(chosen.v.name)} drives it now. {doing(chosen.v, chosen.def, chosen.o, w, session.map.height(chosen.v.pos.x, chosen.v.pos.z))}</p></div>}
        <Btn kind="line" onClick={onNew}>Take a new vehicle instead</Btn>
        <div className="launch-go"><button type="button" className="go" disabled={!chosen} onMouseEnter={() => uiSound('hover')} onClick={() => go.current?.()}>Take over</button><p role="status">{why && `${why.replace(/\.$/, '')}.`}</p></div>
      </footer>
    </>
  );
}
