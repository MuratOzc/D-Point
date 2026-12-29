import type { CSSProperties, ReactNode } from 'react';
import { DECALS, FOLIAGE_NAMES, decalUrl, portraitUrl } from '../../content/looks.ts';
import { PAINTS } from '../../content/paints.ts';
import type { Dress } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { store } from '../../play/store.ts';
import type { HangarLegend } from '../../view/scenes/hangar.ts';
import { liveryOf } from '../../view/vehicles/livery.ts';
import { named, t } from '../../words/index.ts';
import { Glyph, Icon, Key, Opt, Seg, useHand } from '../look/parts.tsx';
import { useStore } from '../parts.tsx';
import { Coat } from './Coat.tsx';

export type Tool = 'stats' | 'paint' | 'badge' | 'crew' | 'bush' | 'armour' | 'xray' | 'hit';
const LEVELS = [0, 1, 2, 3] as const;
const wear = (patch: Partial<Dress>): void => store.set({ look: { ...store.get().look, ...patch } });

function Turning({ hit }: { hit: boolean }) {
  const { hand } = useHand(), g = t().garage;
  if (hand === 'touch') return null;
  return <div className="trn sh">{hit ? <>{hand === 'pad' ? <span className="key round">L</span> : <Key k="W A S D" />}{g.aim}</> : hand === 'keys' && <Key k="A D" />}<Glyph of="turn" />{g.turn}{hand === 'pad' && <><Key k="" p="Y" />{g.closer}</>}</div>;
}
const Swatches = ({ className = '', of }: { className?: string; of: { k: string; on: boolean; name: string; show: ReactNode; pick: () => void }[] }) => (
  <div className={`sw scroll ${className}`}>{of.map((o) => <Opt key={o.k} k={`sw-${o.k}`} g="sw" on={o.on} label={o.name} title={o.name} onPick={o.pick}>{o.show}</Opt>)}</div>
);
function Paints({ def }: { def: VehicleDef }) {
  const { paints } = useStore(), auto = t().common.automatic, worn = PAINTS.find((p) => p.id === paints[def.id]);
  const pick = (id?: string) => { const { [def.id]: _, ...rest } = store.get().paints; store.set({ paints: id ? { ...rest, [def.id]: id } : rest }); };
  const all = [{ id: undefined, name: auto, liveries: (def.kind === 'air' ? ['temperate'] as const : ['temperate', 'arid', 'snow'] as const).map((c) => liveryOf(def, c)) }, ...PAINTS.map((p) => ({ id: p.id, name: named(p.name), liveries: [p.livery] }))];
  return <><h2 className="sh">{worn ? named(worn.name) : auto}</h2><Swatches of={all.map((p) => ({ k: p.id ?? 'auto', on: p.id === worn?.id, name: p.name, show: <Coat liveries={p.liveries} />, pick: () => pick(p.id) }))} /></>;
}
function Pictures({ kind }: { kind: 'crew' | 'badge' }) {
  const { look } = useStore(), g = t().garage, list = DECALS.filter((d) => d.kind === kind), on = list.find((d) => d.id === look.decal);
  return (
    <>
      <h2 className="sh">{on ? <>{named(on.name)}<small>{named(on.blurb)}</small></> : kind === 'crew' ? g.nobody : g.noBadge}</h2>
      <Swatches className="dc" of={[{ k: 'none', on: !on, name: t().common.none, show: <Icon name="none" />, pick: () => { if (on) wear({ decal: null }); } }, ...list.map((d) => ({ k: d.id, on: d === on, name: named(d.name), show: <img src={kind === 'crew' ? portraitUrl(d.id) : decalUrl(d.id)} alt="" draggable={false} />, pick: () => wear({ decal: d.id }) }))]} />
    </>
  );
}
function Bushes({ def }: { def: VehicleDef }) {
  const { look } = useStore();
  if (def.kind === 'air') return <h2 className="sh">{t().garage.groundOnly}</h2>;
  return <><h2 className="sh">{named(FOLIAGE_NAMES[look.foliage])}</h2><Swatches className="bu" of={LEVELS.map((n) => ({ k: String(n), on: look.foliage === n, name: named(FOLIAGE_NAMES[n]), show: n ? Array.from({ length: n }, (_, i) => <Icon key={i} name="leaf" />) : <Icon name="none" />, pick: () => wear({ foliage: n }) }))} /></>;
}
const Ramp = ({ legend, from, to }: { legend: HangarLegend; from: string; to: string }) => <div className="lg sh"><span>{from}</span><i className="rmp" style={{ background: `linear-gradient(90deg,${legend.stops.map((s) => s.color).join()})` }} /><span>{to}</span></div>;

export function Strip({ tool, def, legend, along, onAlong }: { tool: Tool; def: VehicleDef; legend: HangarLegend | null; along: boolean; onAlong: (v: boolean) => void }) {
  const g = t().garage;
  if (tool === 'stats') return null;
  return (
    <div className={`strip in2 strip-${tool}`}>
      {tool === 'paint' && <Paints def={def} />}
      {(tool === 'badge' || tool === 'crew') && <Pictures kind={tool} />}
      {tool === 'bush' && <Bushes def={def} />}
      {tool === 'armour' && legend && <><Seg g="along" className="al" of={[{ id: 0, name: g.asBuilt }, { id: 1, name: g.fromHere }]} value={along ? 1 : 0} onPick={(v) => onAlong(v === 1)} /><Ramp legend={legend} from={`${legend.stops[0].label} mm`} to={`${legend.stops.at(-1)!.label} mm`} /></>}
      {tool === 'hit' && legend && <Ramp legend={legend} from={g.holds} to={g.goesThrough} />}
      {tool === 'xray' && legend && <div className="lg lx sh">{legend.stops.map((s) => <span key={s.label} style={{ '--c': s.color } as CSSProperties}><i />{named(s.label)}</span>)}</div>}
      <Turning hit={tool === 'hit'} />
    </div>
  );
}
