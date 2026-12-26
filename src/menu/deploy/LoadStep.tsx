import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import type { PlayerState } from '../../core/types/state.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { RISK_COLOUR, TIP_COLOUR } from '../../view/scenes/rackColours.ts';
import { cleanMix, fullMix, lightMix, put, rackFill, racksOf, stepOf, total } from '../../battle/ammo.ts';
import { TouchField } from '../Ask.tsx';
import { useStore, uiSound } from '../parts.tsx';
import { repeat } from '../../play/input/repeat.ts';
import { penAt } from '../../battle/ballistics.ts';
import { isHeavyStore, mainGun, maxOf, needsStores, roomFor, spawnCost } from '../../battle/match/index.ts';
import { ROUND_USE } from '../words.ts';
import { loadOf, mixOf, setLoad, storesOf } from './load.ts';
import { Round } from './Round.tsx';

const PACE = { slow: 70, steps: 12, fast: 28 };
const inside = (r: DOMRect, { clientX: x, clientY: y }: { clientX: number; clientY: number }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
const same = (a: readonly number[] | null, b: readonly number[] | null) => !!a && !!b && a.every((n, i) => n === b[i]);

function Step({ label, sign, disabled, onStep }: { label: string; sign: 1 | -1; disabled: boolean; onStep: () => void }) {
  const run = useRef(onStep), halt = useRef(() => {});
  run.current = onStep;
  const stop = () => halt.current();
  useEffect(() => { if (disabled) stop(); return stop; }, [disabled]);
  return (
    <button type="button" className="step" aria-label={label} disabled={disabled} onPointerDown={(e) => { if (e.button) return; stop(); halt.current = repeat(() => run.current(), PACE); }} onPointerMove={(e) => { if (!inside(e.currentTarget.getBoundingClientRect(), e)) stop(); }} onPointerUp={stop} onPointerLeave={stop} onClick={(e) => { if (e.detail === 0) run.current(); }}>
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d={sign > 0 ? 'M6 1v10M1 6h10' : 'M1 6h10'} stroke="currentColor" strokeWidth="2.200" /></svg>
    </button>
  );
}
function Count({ value, max, label, onSet }: { value: number; max: number; label: string; onSet: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null), { touch } = useStore();
  if (touch) return <TouchField className="count" title={`${label.split(',')[0]}, ${max} at most`} label={label} value={String(value)} max={4} digits confirm="Done" onDone={(t) => { if (t) onSet(Math.min(max, Number(t))); }} />;
  return (
    <input className="count" inputMode="numeric" aria-label={label} value={text ?? String(value)} onFocus={(e) => { setText(String(value)); e.target.select(); }} onBlur={() => setText(null)}
      onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 4); setText(t); if (t) onSet(Math.min(max, Number(t))); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.stopPropagation(); e.currentTarget.blur(); } }} />
  );
}
function Mixer({ def }: { def: GroundDef }) {
  useStore();
  const gun = def.weapons[mainGun(def)], mix = mixOf(def)!, room = roomFor(def), sum = total(mix), step = stepOf(def), free = room - sum, [full, setFull] = useState(0);
  const last = cleanMix(def, loadOf(def.id).last), presets = [{ name: 'Full', mix: fullMix(def) }, { name: 'Light', mix: lightMix(def) }, { name: 'Last', mix: last }];
  const change = (next: number[], wanted: number, i: number) => {
    if (!same(next, mix)) { uiSound('tick'); setLoad(def.id, { mix: next }); }
    if (next[i] < Math.min(wanted, maxOf(def, i))) setFull(performance.now());
  };
  const racks = racksOf(def), fill = rackFill(def, mix), hot = racks.filter((r) => r.risk === 'exposed'), lit = hot.filter((r) => fill[racks.indexOf(r)] >= 0.5).length, vented = racks.every((r) => r.risk === 'vented');
  const others = def.weapons.filter((w) => w !== gun && w.kind !== 'mg' && w.kind !== 'nuke');
  return (
    <div className="mixer">
      <div className="presets" role="group" aria-label="Ready mixes">{presets.map((p) => <button key={p.name} type="button" className={same(p.mix, mix) ? 'on' : ''} aria-pressed={same(p.mix, mix)} disabled={!p.mix} onClick={() => { uiSound('tab'); setLoad(def.id, { mix: p.mix! }); }}>{p.name}<small>{p.mix ? total(p.mix) : 'none yet'}</small></button>)}</div>
      <ol>
        {gun.ammo.map((a, i) => {
          const most = maxOf(def, i), n = mix[i], pen = penAt(a.shell, 500);
          return (
            <li key={a.shell.id} style={{ '--c': TIP_COLOUR[a.shell.type] ?? '#93a4ae' } as CSSProperties}>
              <Round type={a.shell.type} />
              <p><b>{a.shell.name}</b><span>{pen >= 30 ? `${Math.round(pen)} mm, ` : ''}{ROUND_USE[a.shell.type]}{a.limited && `. Only ${most}`}</span></p>
              <Step label={`Fewer ${a.shell.name}`} sign={-1} disabled={n <= 0} onStep={() => change(put(def, mixOf(def)!, i, mixOf(def)![i] - step), 0, i)} />
              <Count label={`${a.shell.name}, type a number`} value={n} max={most} onSet={(v) => change(put(def, mix, i, v), v, i)} />
              <Step label={`More ${a.shell.name}`} sign={1} disabled={n >= most} onStep={() => { const now = mixOf(def)!; change(put(def, now, i, now[i] + step), now[i] + step, i); }} />
            </li>
          );
        })}
      </ol>
      <div key={full} className={`hold ${full ? 'bump' : ''}`}>
        <p><b>{sum}</b> of {room} rounds aboard<span>{free > 0 ? `room for ${free}` : 'full: take something out first'}</span></p>
        <div className="hold-bar">{gun.ammo.map((a, i) => <i key={a.shell.id} style={{ width: `${(mix[i] / room) * 100}%`, background: TIP_COLOUR[a.shell.type] }} />)}</div>
        <p className="risk" style={{ '--c': vented ? RISK_COLOUR.vented : lit ? RISK_COLOUR.exposed : RISK_COLOUR.low } as CSSProperties}>
          {sum < 1 ? 'Take at least one round.' : vented ? 'The racks sit behind blow-out panels. If one is hit it burns out and the crew lives.' : lit ? `${lit} of ${hot.length} exposed ${hot.length === 1 ? 'rack holds' : 'racks hold'} rounds. A hit there is usually the end.` : hot.length ? 'The exposed racks are empty. A side hit has less to set off.' : 'The racks lie low, behind the tracks.'}
        </p>
        {others.map((w) => <p key={w.id} className="note">Also aboard: {total(w.ammo.map((a) => a.count))} rounds for the {w.name}.</p>)}
      </div>
    </div>
  );
}
const counts = (w: WeaponDef) => { const n = total(w.ammo.map((a) => a.count)); return `${n > 1 ? `${n} × ` : ''}${w.ammo[0].shell.name}`; };
function Stores({ def, me, point, nuke }: { def: AirDef; me: PlayerState; point: SpawnOptions['point']; nuke: boolean }) {
  useStore();
  const heavy = def.weapons.filter((w) => isHeavyStore(w) && (!nuke || w.kind !== 'bombs')), light = def.weapons.filter((w) => !isHeavyStore(w) && w.kind !== 'nuke'), now = storesOf(def), fixed = needsStores(def) || nuke;
  const seen = (list: WeaponDef[]) => [...new Set(list.map(counts))];
  const options = [{ id: 'guns' as const, name: 'Guns only', list: seen(light), note: 'Lighter and quicker to turn. For hunting aircraft.' }, { id: 'full' as const, name: 'Full stores', list: [...seen(heavy), ...seen(light)], note: 'Bombs and rockets for vehicles and sites. Heavy until they are gone.' }].filter((o) => !fixed || o.id === 'full');
  return (
    <div className="stores">
      {options.map((o) => (
        <button key={o.id} type="button" className={now === o.id ? 'on' : ''} aria-pressed={now === o.id} disabled={fixed} onClick={() => { uiSound('tab'); setLoad(def.id, { stores: o.id }); }}>
          <b>{nuke ? 'One atomic bomb' : fixed ? 'Always full' : o.name}</b>{!nuke && <em>{spawnCost(def, { point, stores: o.id }, me)}</em>}
          <ul>{o.list.map((t) => <li key={t}>{t}</li>)}</ul>
          <span>{nuke ? 'It falls for 25 seconds. Drop it over the enemy side and turn away.' : fixed ? 'This type does not fly without its load.' : o.note}</span>
        </button>
      ))}
    </div>
  );
}
export function LoadStep({ def, me, point, nuke }: { def: GroundDef | AirDef; me: PlayerState; point: SpawnOptions['point']; nuke: boolean }) {
  return def.kind === 'ground' ? <Mixer key={def.id} def={def} /> : <Stores def={def} me={me} point={point} nuke={nuke} />;
}
