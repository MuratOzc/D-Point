import { memo, useEffect, useRef } from 'react';
import { BLOCS } from '../../content/blocs.ts';
import { picked, roster } from '../../content/index.ts';
import { asset } from '../../core/files.ts';
import type { Era, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { t } from '../../words/index.ts';
import { landOf } from '../deploy/order.ts';
import { Field, kindGroup, kindOf, type Kind } from '../look/parts.tsx';

const ORDER: readonly Kind[] = ['light', 'car', 'mbt', 'ifv', 'medium', 'heavy', 'td', 'spaa', 'sled', 'helicopter', 'fighter', 'attacker', 'bomber'];
export const cardOf = (id: VehicleId): string => asset(`cards/${picked(id)}.webp`);

interface Group { name: string; list: VehicleDef[]; }
export function groupsOf(era: Era): Group[] {
  const out: Group[] = [];
  for (const k of ORDER) {
    const list = roster(era).filter((d) => kindOf(d) === k).sort((a, b) => a.cost - b.cost), name = kindGroup(k), last = out.at(-1);
    if (!list.length) continue;
    if (last?.name === name) last.list.push(...list); else out.push({ name, list });
  }
  return out;
}
export const Rack = memo(function Rack({ era, value, other, otherIs, onPick }: { era: Era; value: VehicleId; other?: VehicleId; otherIs?: string; onPick: (id: VehicleId) => void }) {
  const box = useRef<HTMLDivElement>(null), c = t().common;
  useEffect(() => { box.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }, [era, value]);
  const cell = (d: VehicleDef) => (
    <Field key={d.id} k={`v-${d.id}`} g="v" className="vh" on={d.id === value} label={d.name} onPick={() => onPick(d.id)}>
      <img src={cardOf(d.id)} alt="" draggable={false} /><span>{d.short}</span>{d.id === other && <em>{otherIs}</em>}
    </Field>
  );
  return (
    <div className="rk scroll" ref={box}>
      <div className="hd sh"><i />{BLOCS[era].map((b) => <span key={b}>{c.blocs[b]}</span>)}</div>
      {groupsOf(era).map(({ name, list }) => (
        <div key={name} className="ct">
          <div className="lb">{name}</div>
          {name === kindGroup('sled') ? <div className="duo">{list.map(cell)}</div> : [0, 1].map((land) => <div key={land}>{list.filter((d) => landOf(d) === land).map(cell)}</div>)}
        </div>
      ))}
    </div>
  );
});
