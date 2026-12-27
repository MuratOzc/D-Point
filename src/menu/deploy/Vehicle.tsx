import { useLayoutEffect, useState } from 'react';
import type { GameSession } from '../../battle/session.ts';
import { spawnCost } from '../../battle/match/index.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import type { PlayerState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef } from '../../content/index.ts';
import type { OfferWire } from '../../net/protocol.ts';
import type { Game } from '../../play/Game.ts';
import { lookOf, shown } from '../../play/store.ts';
import { Back, Board, Field, Icon, KindIcon, Opt, Screen, Tabs, kindName, kindOf, usePhone } from '../look/parts.tsx';
import { useStore } from '../parts.tsx';
import { Score, SitePin, ownTeam } from '../war/Score.tsx';
import { battleKey } from '../war/keys.ts';
import { condition, doing, nearestSite } from './bots.ts';
import { mixOf, storesOf } from './load.ts';
import { Loads } from './Loads.tsx';
import { VehiclePicture } from './VehiclePicture.tsx';

export type Source = 'new' | 'bot' | 'nuke';
const NAME: Record<Source, string> = { new: 'New vehicle', bot: 'From a bot', nuke: 'Nuclear bomber' };
const FRAME = { left: 0.55, right: 1, top: 0.1, bottom: 0.6 }, PHONE_FRAME = { left: 0.54, right: 0.99, top: 0.14, bottom: 0.7 };

export interface VehicleProps {
  game: Game; session: GameSession; me: PlayerState; list: readonly VehicleDef[]; def: VehicleDef; source: Source; sources: readonly Source[]; offers: readonly OfferWire[]; bot: number | null; why: string | null; told: string | null; back: string;
  onPick: (id: VehicleId) => void; onSource: (s: Source) => void; onBot: (vehicleId: number) => void; onGo: () => void; onBack: () => void;
}
export function Vehicle({ game, session, me, list, def, source, sources, offers, bot, why, told, back, onPick, onSource, onBot, onGo, onBack }: VehicleProps) {
  useStore();
  const phone = usePhone(), [open, setOpen] = useState(false), { muster } = game, w = session.world, team = ownTeam(session), sp = Math.floor(me.sp);
  const known = offers.flatMap((o) => { const v = w.vehicles.get(o.id); return v?.alive ? [{ o, v, def: getDef(v.defId) }] : []; }), taken = known.find((k) => k.v.id === bot), seen = source === 'bot' ? taken?.def : def, look = lookOf(def), mix = source === 'nuke' ? null : mixOf(def), stores = storesOf(def);
  useLayoutEffect(() => { muster.begin(); Object.assign(muster.frame, phone ? PHONE_FRAME : FRAME); return () => muster.end(); }, [muster, phone]);
  useLayoutEffect(() => {
    if (source === 'bot') { if (taken) muster.follow(taken.v); return; }
    muster.show({ id: def.id, look, team, point: def.kind === 'air' && !def.rotor ? (source === 'nuke' ? 'air' : 'runway') : 1 });
  });
  const bump = (by: 1 | -1) => { const next = sources[sources.indexOf(source) + by]; if (next) onSource(next); };
  const card = (d: VehicleDef) => {
    const cost = spawnCost(d), can = cost <= sp;
    return (
      <Field key={d.id} k={`v-${d.id}`} g="vehicle" grid className="car-card" on={d.id === def.id} off={!can} onPick={() => onPick(d.id)}>
        <VehiclePicture id={d.id} /><b>{d.short}</b><span className="c"><KindIcon kind={kindOf(d)} /></span><span className={`p ${can ? 'pts' : ''}`}>{can ? cost : `${cost - sp} short`}</span>
      </Field>
    );
  };
  return (
    <Screen name="vehicle" shades="t" hints={source === 'nuke' ? undefined : [['dpad', 'Choose']]} first={source === 'bot' ? `[data-k="b-${bot}"]` : source === 'nuke' ? '[data-board]' : `[data-k="v-${def.id}"]`} board={onGo} back={onBack} bump={bump} onKey={battleKey} drag={(dx) => muster.turn(-dx * 0.0062)} stick={(x) => muster.turn(-x * 2.1)}>
      <i className={`shade ${source === 'nuke' ? 'l' : 'vl'}`} /><i className="shade vr" />
      <Back>{back}</Back>
      {!phone && <Score session={session} />}
      <div className="ptb sh"><h1 className="pts">{sp}<small> points</small></h1></div>
      {sources.length > 1 && <Tabs g="source" of={sources.map((id) => ({ id, name: NAME[id] }))} value={source} onPick={onSource} className="vt" keys={phone ? undefined : ['Q', 'LB', 'E', 'RB']} />}
      {source === 'new' && <div className="cards scroll in2">{list.map(card)}</div>}
      {source === 'bot' && (
        <div className="cards bots scroll in2">
          {known.map(({ v, def: d }) => { const c = condition(v, d); return (
            <Field key={v.id} k={`b-${v.id}`} g="bot" grid className="car-card" on={v.id === bot} onPick={() => onBot(v.id)}>
              <VehiclePicture id={d.id} /><b>{d.short}</b><span className="p"><SitePin site={nearestSite(w.zones, v.pos)} own={team} /></span><span className={`h ${c.tone === 'fine' ? 'dim' : 'amber'}`}>{c.text}</span>
            </Field>
          ); })}
          {!known.length && <p className="none sh">Every bot of your side is out of its vehicle. New ones come within seconds.</p>}
        </div>
      )}
      {seen && <div className="vn sh in3"><h1>{seen.short}</h1><p><KindIcon kind={kindOf(seen)} />{source === 'nuke' ? 'Nuclear bomber' : kindName(seen)}</p>{source === 'bot' && taken && <p className="doing">{`${shown(taken.v.name)}: ${doing(taken.v, taken.def, taken.o, w, session.map.height(taken.v.pos.x, taken.v.pos.z))}`}</p>}</div>}
      {source === 'new' && <Loads def={def} open={!phone || open} />}
      {source === 'nuke' && <div className="load nk in3"><p className="sh">One bomb. It ends the battle where it falls.</p></div>}
      {phone && source === 'new' && <Opt k="open" press on={open} className="more" label="Ammunition" onPick={() => setOpen(!open)}><Icon name="rows" /></Opt>}
      <Board className="go" off={!!why || (source === 'bot' && !taken)}>{source === 'bot' ? 'Take over' : 'Select'}</Board>
      {(why ?? told) && <p className="why sh" role="status">{why ?? told}</p>}
    </Screen>
  );
}
