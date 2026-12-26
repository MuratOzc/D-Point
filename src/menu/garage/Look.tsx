import type { VehicleDef } from '../../core/types/vehicles.ts';
import { useRef } from 'react';
import type { Dress } from '../../core/types/state.ts';
import { DECALS, FOLIAGE_CONCEALMENT, FOLIAGE_NAMES, decalUrl } from '../../content/looks.ts';
import { PAINTS } from '../../content/paints.ts';
import { store } from '../../play/store.ts';
import { liveryOf } from '../../view/vehicles/livery.ts';
import { useArrows } from '../arrows.ts';
import { Choice, uiSound, useStore } from '../parts.tsx';
import { Coat } from './Coat.tsx';

const LEVELS = ([0, 1, 2, 3] as const).map((l) => ({ id: String(l) as '0' | '1' | '2' | '3', name: ['None', 'Some', 'Many', 'Hedge'][l] }));
const wear = (patch: Partial<Dress>): void => store.set({ look: { ...store.get().look, ...patch } });

export function Bushes({ online, onPick }: { online: boolean; onPick?: () => void }) {
  const { look } = useStore(), level = look.foliage;
  return (
    <div className="bushes">
      <Choice label="Bushes" value={String(level) as '0'} options={LEVELS} onChange={(v) => { wear({ foliage: Number(v) as Dress['foliage'] }); onPick?.(); }} />
      <p className="note"><b>{FOLIAGE_NAMES[level]}.</b> {online || !level ? 'Branches break up your outline, so the enemy takes longer to find you.' : `Hold still and hold your fire, and bots must come ${Math.round((1 - FOLIAGE_CONCEALMENT[level]) * 100)} % closer to spot you.`}</p>
    </div>
  );
}
export function Coats({ def, onPick }: { def: VehicleDef; onPick?: () => void }) {
  const { paints } = useStore(), box = useRef<HTMLDivElement>(null), worn = PAINTS.find((p) => p.id === paints[def.id]);
  useArrows(box);
  const pick = (id: string | undefined) => { const { [def.id]: _, ...rest } = store.get().paints; uiSound('select'); store.set({ paints: id ? { ...rest, [def.id]: id } : rest }); onPick?.(); };
  const all = [{ id: undefined, name: 'Automatic', liveries: (def.kind === 'air' ? ['temperate'] as const : ['temperate', 'arid', 'snow'] as const).map((c) => liveryOf(def, c)) }, ...PAINTS.map((p) => ({ id: p.id, name: p.name, liveries: [p.livery] }))];
  return (
    <section className="coats">
      <h3>Paint</h3>
      <div ref={box}>{all.map((p) => <button key={p.name} type="button" className={p.id === worn?.id ? 'on' : ''} aria-pressed={p.id === worn?.id} onClick={() => pick(p.id)}><Coat liveries={p.liveries} /><span>{p.name}</span></button>)}</div>
    </section>
  );
}
export function Pictures({ onPick }: { onPick?: () => void }) {
  const { look } = useStore(), pick = (decal: string | null) => { uiSound('select'); wear({ decal }); onPick?.(); };
  return (['crew', 'badge'] as const).map((kind) => {
    const list = DECALS.filter((d) => d.kind === kind);
    return list.length > 0 && (
      <section key={kind} className={`pictures pictures-${kind}`}>
        <h3>{kind === 'crew' ? 'Crew' : 'Badges'}</h3>
        <div>
          {kind === 'crew' && <button type="button" className={look.decal ? '' : 'on'} aria-pressed={!look.decal} onClick={() => pick(null)}><i>No picture</i></button>}
          {list.map((d) => (
            <button key={d.id} type="button" className={look.decal === d.id ? 'on' : ''} aria-pressed={look.decal === d.id} aria-label={d.name} title={kind === 'badge' ? d.name : d.blurb} onClick={() => pick(d.id)}><img src={decalUrl(d.id)} alt="" draggable={false} loading="lazy" />{kind === 'crew' && <span>{d.name}</span>}</button>
          ))}
        </div>
      </section>
    );
  });
}
export function Look({ def, onCrew }: { def: VehicleDef; onCrew?: () => void }) {
  const { look } = useStore(), who = DECALS.find((d) => d.id === look.decal);
  return <div className="look">{def.kind === 'ground' && <Bushes online={false} />}<Coats def={def} /><Pictures onPick={onCrew} /><p className="note">{who ? <><b>{who.name}.</b> {who.blurb}</> : 'Pick someone for the paint. Everybody in the battle sees it.'}</p></div>;
}
