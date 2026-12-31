import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { GameSession } from '../../battle/session.ts';
import { spawnCost, spawnError } from '../../battle/match/index.ts';
import { sidesOpenS } from '../../battle/match/seats.ts';
import type { Bloc, Era, Team, VehicleId } from '../../core/types/ids.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { PlayerState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { enlisted, getDef, nukeCarrier, startsForward } from '../../content/index.ts';
import type { NetSession } from '../../net/client.ts';
import type { Game } from '../../play/Game.ts';
import { lookOf, store } from '../../play/store.ts';
import { t } from '../../words/index.ts';
import { Sure } from '../look/parts.tsx';
import { uiSound, useStore, useTick } from '../parts.tsx';
import { openPause } from '../war/keys.ts';
import { mixOf, setLoad, storesOf } from './load.ts';
import { byPrice } from './order.ts';
import { Teams } from './Teams.tsx';
import { Vehicle, type Source } from './Vehicle.tsx';
import { Where, type Point } from './Where.tsx';

type Step = 'teams' | 'vehicle' | 'where';
const usual = { vehicle: {} as Partial<Record<Era | Bloc, VehicleId>>, ground: 1 as number, air: 'air' as 'air' | 'runway', source: 'new' as Source };
const short = (why: string | null) => why?.replace(/^Not enough spawn points: (\d+) needed, (\d+) available$/, (_, need: string, have: string) => t().common.pointsShort(Number(need) - Number(have))) ?? null;
const refusal = (s: GameSession) => (s as Partial<NetSession>).refused ?? null;
const offersOf = (s: GameSession) => (s as Partial<NetSession>).offers ?? null;
const firstPick = (list: readonly VehicleDef[], sp: number, last: VehicleId | undefined): VehicleId => {
  const can = list.filter((d) => spawnCost(d) <= sp);
  return can.find((d) => d.id === last)?.id ?? can.filter((d) => d.kind === 'ground').at(-1)?.id ?? can.at(-1)?.id ?? list[0].id;
};

/** While the map still loads: the first picture is drawn once behind the loading screen, without a page that could answer a key. */
function Rehearsal({ game, session, me }: { game: Game; session: GameSession; me: PlayerState }) {
  const { muster } = game, { world } = session, { team, choosing, sp } = me;
  useLayoutEffect(() => {
    if (choosing) { muster.duel.begin(world.era, !!world.sleds); return () => muster.duel.end(); }
    const list = byPrice(enlisted(world, team)), def = getDef(firstPick(list, sp, usual.vehicle[world.blocs?.[team] ?? world.era]));
    muster.begin();
    muster.show({ id: def.id, look: lookOf(def), team, point: startsForward(def) ? 1 : 'runway' });
    return () => muster.end();
  }, [muster, world, team, choosing, sp]);
  return null;
}
export function Deploy({ game }: { game: Game }) {
  useTick(5);
  const s = game.session, me = s?.world.players.get(s.localPlayerId);
  if (s && me && store.get().rehearsal) return <Rehearsal game={game} session={s} me={me} />;
  return s && me ? <Desk key={s.world.weatherPlan.seed} game={game} session={s} me={me} /> : null;
}
function Desk({ game, session, me }: { game: Game; session: GameSession; me: PlayerState }) {
  useTick(5);
  useStore();
  const w = session.world, { team } = me, group = w.blocs?.[team] ?? w.era, list = byPrice(enlisted(w, team)), offers = offersOf(session), strike = me.nukeReady && !me.nukeUsed;
  const [wanted, setStep] = useState<Step>(me.choosing ? 'teams' : 'vehicle'), [picked, setPicked] = useState<VehicleId | null>(null), [asked, setAsked] = useState<Team | null>(null), [source, setSource] = useState<Source>(refusal(session) ? usual.source : 'new'), [bot, setBot] = useState<number | null>(null), [ground, setGround] = useState(usual.ground), [air, setAir] = useState(usual.air), [error, setError] = useState<string | null>(null), [leaving, setLeaving] = useState(false);
  const step = me.choosing ? 'teams' : wanted, sources: Source[] = ['new', ...(offers ? ['bot' as const] : []), ...(strike ? ['nuke' as const] : [])], from = sources.includes(source) ? source : 'new', nuke = from === 'nuke';
  const offered = useRef<VehicleId | null>(null), known = list.find((d) => d.id === offered.current);
  if (!known || spawnCost(known) > me.sp) offered.current = firstPick(list, me.sp, usual.vehicle[group]);
  const id = picked && list.some((d) => d.id === picked) ? picked : offered.current!, def = getDef(nuke ? nukeCarrier(w, team) : id), aloft = !startsForward(def), point: Point = aloft ? (nuke ? 'air' : air) : ground;
  const { life } = game, free = sidesOpenS(w, me) > 0 && w.phase !== 'ended' && !life.died, chosen = bot !== null && offers?.some((o) => o.id === bot && w.vehicles.get(o.id)?.alive) ? bot : offers?.find((o) => w.vehicles.get(o.id)?.alive)?.id ?? null;
  useEffect(() => { if (asked && !me.choosing && me.team === asked) { setAsked(null); setStep('vehicle'); } }, [asked, me.choosing, me.team]);
  useEffect(() => { setError(null); }, [id, from, point, bot, step]);

  const mix = mixOf(def), stores = storesOf(def), opts: SpawnOptions = { point, look: lookOf(def), ...(mix && { ammo: mix }), ...(def.kind === 'air' && !nuke && { stores }), ...(nuke && { nuke: true }) };
  const wait = w.phase === 'ended' ? 0 : Math.max(0, me.respawnAt - w.time), cost = spawnCost(def, nuke), poor = cost > me.sp ? t().common.pointsShort(Math.ceil(cost - me.sp)) : null;
  const deploy = () => {
    usual.source = from;
    const e = game.spawn(def.id, opts);
    if (e) { setError(e); uiSound('error'); return; }
    if (mix) setLoad(def.id, { mix, last: mix });
    game.hudOverlay.feeds.ownDeath = null;
    store.set({ lastDeath: null });
  };
  const take = () => { if (chosen === null) return; usual.source = 'bot'; const e = game.takeOver(chosen); if (e) { setError(e); uiSound('error'); } };
  const pickSide = (side: Team) => { const e = me.choosing || side !== team ? game.chooseTeam(side) : null; if (e) { uiSound('error'); store.set({ toast: e }); return; } setAsked(side); };
  const back = life.canRide ? t().deploy.watch : free ? t().deploy.teams : t().deploy.pause;
  if (step === 'teams') return (
    <>
      <Teams game={game} session={session} onSide={pickSide} onBack={() => { if (me.choosing) setLeaving(true); else openPause(); }} />
      {leaving && <Sure title={t().common.leaveBattleQ} yes={t().common.leaveBattle} onYes={() => game.leave()} onNo={() => setLeaving(false)} />}
    </>
  );
  if (step === 'where') return <Where game={game} session={session} air={aloft} point={point} wait={wait} why={wait > 0 ? null : short(error ?? spawnError(w, session.map, me.id, def.id, opts))} onPoint={(p) => { if (typeof p === 'number') setGround(usual.ground = p); else setAir(usual.air = p); }} onDeploy={deploy} onBack={() => setStep('vehicle')} />;
  return (
    <Vehicle game={game} session={session} me={me} list={list} def={def} source={from} sources={sources} offers={offers ?? []} bot={chosen} back={back} why={from === 'new' ? poor : null} told={error ?? (from === usual.source ? refusal(session) : null)}
      onPick={(v) => { usual.vehicle[group] = v; setPicked(v); }} onSource={setSource} onBot={setBot} onGo={() => { if (from === 'bot') take(); else setStep('where'); }}
      onBack={() => { if (life.canRide) life.rideAlong(); else if (free) setStep('teams'); else openPause(); }} />
  );
}
