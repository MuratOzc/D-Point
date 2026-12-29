import type { VehicleDef } from '../../core/types/vehicles.ts';
import { named, t } from '../../words/index.ts';
import { Opt, usePhone } from '../look/parts.tsx';
import { standings, stores, type Standing } from './measure.ts';

const X = (f: number) => 10 + f * 320;
const Line = ({ at, others }: Standing) => (
  <svg className="dl" viewBox="0 0 340 26" aria-hidden="true">
    <path d="M10 14H330" stroke="rgba(255,255,255,.4)" strokeWidth="2" />
    {others.map((o, i) => <circle key={i} cx={X(o)} cy="14" r="4" fill="#a4aaa6" />)}
    <path className="me" style={{ transform: `translateX(${X(at)}px)` }} d="M-9 2h18v13l-9 10l-9-10z" stroke="#0e1113" strokeWidth="2" />
  </svg>
);
export function Stats({ def, onFacts }: { def: VehicleDef; onFacts: () => void }) {
  const g = t().garage, carries = stores(def), ph = usePhone();
  return (
    <div className="st sh in2">
      <p className="key1"><svg width="18" height="22" aria-hidden="true"><path d="M1 1h16v12l-8 8l-8-8z" fill="var(--acc)" /></svg>{g.thisOne}<svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" fill="#a4aaa6" /></svg>{g.others}<span>{g.better}</span></p>
      {standings(def).map((s) => <div key={s.name}><p>{named(s.name)}</p><span className="v">{s.value} <small>{named(s.unit)}</small></span><Line {...s} /></div>)}
      {carries.length > 0 && !ph && <div className="cy"><p>{g.carries}</p>{carries.slice(0, 4).map((c) => <span key={c}>{c}</span>)}</div>}
      <Opt k="facts" press className="more" onPick={onFacts}>{g.allFacts}</Opt>
    </div>
  );
}
