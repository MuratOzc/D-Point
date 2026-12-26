import './deploy.css';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Bloc, Era, VehicleId } from '../../core/types/ids.ts';
import type { GameSession } from '../../battle/session.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { PlayerState } from '../../core/types/state.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import { enlisted, getDef, nukeCarrier, startsForward } from '../../content/index.ts';
import { DECALS, FOLIAGE_NAMES, decalUrl, portraitUrl } from '../../content/looks.ts';
import { TIP_COLOUR } from '../../view/scenes/rackColours.ts';
import { fullMix, lightMix, total, type Mix } from '../../battle/ammo.ts';
import type { Game } from '../../play/Game.ts';
import { lookOf, shown, store } from '../../play/store.ts';
import { mainGun, roomFor, spawnCost, spawnError } from '../../battle/match/index.ts';
import { liveryOf } from '../../view/vehicles/livery.ts';
import { penAt } from '../../battle/ballistics.ts';
import { sidesOpenS } from '../../battle/match/seats.ts';
import { freeRoam } from '../../battle/match/size.ts';
import { DeployMap, MapPiece, metres, pointName, siteWays, type Point } from './DeployMap.tsx';
import { Bushes, Coats, Pictures } from '../garage/Look.tsx';
import { Btn, copyText, uiSound, useEscape, useStore, useTick } from '../parts.tsx';
import { codeLabel } from '../../play/input/keys.ts';
import { either } from '../../play/input/pad/layout.ts';
import { onPhone } from '../../play/input/touching.ts';
import { Callouts } from './Callouts.tsx';
import { CARD, Cards, type Card } from './Cards.tsx';
import type { Box } from './corners.ts';
import { mixOf, setLoad, storesOf } from './load.ts';
import { LoadStep } from './LoadStep.tsx';
import type { NetSession } from '../../net/client.ts';
import { Slow } from '../Slow.tsx';
import { Sides } from './Sides.tsx';
import { Death, Facts } from './Side.tsx';
import { TakeOver } from './TakeOver.tsx';
import { VehicleStep, leastCost } from './VehicleStep.tsx';

const STEPS = ['vehicle', 'look', 'load', 'spawn'] as const;
type Step = (typeof STEPS)[number] | 'team' | 'report';
const opened = { battle: '', cards: new Set<string>() };
const favourite = { last: {} as Partial<Record<Era | Bloc, VehicleId>>, ground: 1 as number, air: 'air' as 'air' | 'runway' };
const SIDE = 33.4, FOOT = 11.5, GAP = CARD.inset, EDIT = 31, MAP = 57.8, TAKE = 28, BAND = CARD.h + GAP * 1.3;
const inRem = () => { const rem = parseFloat(getComputedStyle(document.documentElement).fontSize); return { rem, w: innerWidth / rem, h: innerHeight / rem }; };
function phoneFrame() {
  const size = (s: string, side: 'offsetWidth' | 'offsetHeight') => document.querySelector<HTMLElement>(`.deploy ${s}`)?.[side] ?? 0, cards = size('.cards', 'offsetHeight'), left = (size('.editor', 'offsetWidth') || size('.garage', 'offsetWidth')) + 12;
  return { left: left / innerWidth, right: 0.99, top: 0.03, bottom: 0.98 - (size('.launch', 'offsetHeight') + cards) / innerHeight };
}
const stageBox = (): Box => { const { rem } = inRem(); return { x: SIDE * rem, y: 0, w: innerWidth - SIDE * rem, h: innerHeight - FOOT * rem }; };

function Invite({ link }: { link: string }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 2500); return () => clearTimeout(t); }, [done]);
  return <button type="button" className="invite" onClick={() => { uiSound('click'); setDone(copyText(link)); }}>{done ? 'Link copied' : 'Copy invite link'}</button>;
}
function Editor({ step, title, onBack, children }: { step: Step; title: string; onBack: () => void; children: ReactNode }) {
  return (
    <section className={`editor editor-${step}`} aria-label={title}>
      <header><h1>{title}</h1><button type="button" className="done" onClick={onBack}>Done</button></header>
      <div className="editor-body" tabIndex={-1}>{children}</div>
    </section>
  );
}
const plain = (why: string | null) => why?.replace(/^Not enough spawn points: (\d+) needed, (\d+) available$/, (_, need: string, have: string) => `${Number(need) - Number(have)} points short`) ?? null;

const MOST = 30;
function Shells({ def, mix }: { def: GroundDef; mix: Mix }) {
  const ammo = def.weapons[mainGun(def)].ammo, sum = total(mix), n = Math.min(MOST, sum), kinds = Array.from({ length: n }, (_, i) => { let at = ((i + 0.5) / n) * sum, k = 0; while (k < mix.length - 1 && at >= mix[k]) at -= mix[k++]; return k; });
  return <svg className="shells" viewBox={`0 0 ${MOST * 10} 22`} preserveAspectRatio="xMinYMid meet" aria-hidden="true">{kinds.map((k, i) => <g key={i} transform={`translate(${i * 10} 0)`}><path d="M1 9H9V22H1Z" fill="#b98f3e" /><path d="M1.500 9C1.500 5 3.500 1.500 5 0C6.500 1.500 8.500 5 8.500 9Z" fill={TIP_COLOUR[ammo[k].shell.type] ?? '#93a4ae'} /></g>)}</svg>;
}
function weakLoad(def: GroundDef, mix: Mix) {
  const pens = def.weapons[mainGun(def)].ammo.map((a) => penAt(a.shell, 500)), best = Math.max(...pens);
  return best > 60 && Math.max(0, ...pens.filter((_, i) => mix[i] > 0)) < best * 0.55;
}
const SEEN_M = 450;

export function Deploy({ game }: { game: Game }) {
  useTick(5);
  const s = game.session, me = s?.world.players.get(s.localPlayerId);
  return <Desk key={me && s?.world.blocs?.[me.team]} game={game} />;
}
function Desk({ game }: { game: Game }) {
  useTick(5);
  const { look, lobby, pad, touch, escOpen } = useStore(), session = game.session, me = session?.world.players.get(session.localPlayerId), feeds = game.hudOverlay.feeds;
  const era = session?.world.era ?? 'ww2', world = session?.world ?? { era }, team = me?.team ?? 'blue', list = enlisted(world, team), group = session?.world.blocs?.[team] ?? era, afford = (d: VehicleDef) => !!me && leastCost(d, me) <= me.sp;
  const [id, setId] = useState<VehicleId>(() => { const last = favourite.last[group], fav = last && list.some((d) => d.id === last) ? last : null; return fav && afford(getDef(fav)) ? fav : list.filter((d) => d.kind === 'ground' && afford(d)).sort((a, b) => Number(a.cls === 'td') - Number(b.cls === 'td') || b.cost - a.cost)[0]?.id ?? fav ?? list[0].id; });
  const [spot, setSpot] = useState<Point>(favourite.ground), [nuke, setNuke] = useState(false), [error, setError] = useState<string | null>(null), [step, setStep] = useState<Step>('vehicle'), [close, setClose] = useState(true), [peek, setPeek] = useState<VehicleId | null>(null), [fresh, setFresh] = useState(false), offers = fresh || session?.mode !== 'online' ? null : (session as NetSession).offers;
  const def = getDef(nuke ? nukeCarrier(world, team) : id), air = def.kind === 'air', aloft = !startsForward(def), point = aloft ? (nuke ? 'air' : typeof spot === 'string' ? spot : favourite.air) : typeof spot === 'number' ? spot : favourite.ground;
  const mix = mixOf(def), stores = storesOf(def), worn = lookOf(def), { muster } = game, editing = step === 'look' || step === 'load', report = !!feeds.ownDeath;
  const back = () => { uiSound('back'); setStep('vehicle'); };
  useEscape(() => { if (step === 'vehicle') store.set({ escOpen: !store.get().escOpen }); else back(); });
  useEffect(() => { if (typeof spot === 'number') favourite.ground = spot; else favourite.air = spot; }, [spot]);
  const taking = offers !== null;
  useLayoutEffect(() => { muster.begin(); return () => muster.end(); }, [muster]);
  useLayoutEffect(() => { if (!taking) muster.show({ id: def.id, look: worn, team, point, mix, stores }); });
  useLayoutEffect(() => { muster.focus(step === 'load' ? 'racks' : step === 'look' && look.decal && close ? 'art' : 'whole'); }, [muster, step, look.decal, close]);
  useLayoutEffect(() => { muster.onTap = step === 'vehicle' ? null : back; return () => { muster.onTap = null; }; }, [muster, step]);
  useLayoutEffect(() => {
    const place = () => {
      if (!innerWidth || !innerHeight) return;
      if (onPhone()) { Object.assign(muster.frame, phoneFrame()); return; }
      const { w, h } = inRem(), low = h - FOOT, beside = editing || step === 'team' ? EDIT : taking ? TAKE : step === 'spawn' && w - SIDE - MAP > 24 ? MAP : 0, band = beside ? 2 : BAND;
      Object.assign(muster.frame, { left: (SIDE + (beside ? GAP + beside + 1 : 1)) / w, right: 1 - 1 / w, top: band / h, bottom: (low - band) / h });
    };
    place();
    addEventListener('resize', place);
    return () => removeEventListener('resize', place);
  }, [muster, editing, step, taking, touch]);

  const go = useRef<(() => void) | null>(null), openRef = useRef<(s: Step) => void>(() => {});
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (store.get().screen !== 'deploy' || store.get().escOpen || e.repeat && e.key === 'Enter' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement, typing = el instanceof HTMLInputElement && el.type !== 'range' && el.type !== 'radio';
      if (typing) return;
      if (e.key === 'Enter' && !el.matches?.('button:not(.on)')) { e.preventDefault(); go.current?.(); }
      const n = /^Digit([1-4])$/.exec(e.code);
      if (n && !taking) { uiSound('tab'); openRef.current(STEPS[Number(n[1]) - 1]); }
      if (e.code === 'KeyR' && !e.repeat) game.rideAlong();
      if (e.code === 'KeyQ') muster.turn(-0.14);
      if (e.code === 'KeyE') muster.turn(0.14);
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [game, muster, taking]);
  if (!session || !me) return null;

  const w = session.world, roam = freeRoam(w), t = Math.max(0, Math.ceil(w.clock)), canChange = lobby && sidesOpenS(w, me) > 0;
  const foot = (
    <footer>
      <p><span className="tickets">{roam ? 'Free roam' : <><b className="blue">Blue {Math.max(0, Math.ceil(w.tickets.blue))}</b>, <b className="red">Red {Math.max(0, Math.ceil(w.tickets.red))}</b></>}</span>{!taking && <b className="points">{Math.floor(me.sp)} points</b>}</p>
      <p><span className="clock">{w.phase === 'ended' ? 'Battle over' : <>{w.phase === 'warmup' && 'Starts in '}{Math.floor(t / 60)}:{String(t % 60).padStart(2, '0')}</>}</span>{lobby && <button type="button" className="my-side" onClick={() => { uiSound('tab'); setStep(step === 'team' ? 'vehicle' : 'team'); }}>{canChange ? 'Change side, invite' : 'Sides, invite'}</button>}</p>
    </footer>
  );
  const sides = step === 'team' && <Editor step="team" title={lobby ? shown(lobby.name) : 'Your side'} onBack={back}><Sides game={game} session={session} />{lobby && <Invite link={lobby.invite} />}</Editor>;
  if (offers) return <main className="deploy"><TakeOver key={me.team} game={game} session={session as NetSession} me={me} offers={offers} go={go} foot={foot} editor={sides} onNew={() => { setStep('vehicle'); setFresh(true); }} /></main>;

  const opts: SpawnOptions = { point, look: worn, ...(mix && { ammo: mix }), ...(air && !nuke && { stores }), ...(nuke && { nuke: true }) }, wait = w.phase === 'ended' ? 0 : Math.max(0, me.respawnAt - w.time), why = spawnError(w, session.map, me.id, def.id, opts), cost = spawnCost(def, opts, me);
  const deploy = () => {
    const e = game.spawn(def.id, opts);
    setError(e);
    if (e) { uiSound('error'); return; }
    if (mix) setLoad(def.id, { mix, last: mix });
    feeds.ownDeath = null;
    store.set({ lastDeath: null });
  };
  const blocked = wait > 0 || !!why, reason = plain(error ?? why);
  go.current = blocked ? null : deploy;
  const battle = `${session.mode} ${w.weatherPlan.seed}`;
  if (opened.battle !== battle) { opened.battle = battle; opened.cards.clear(); }
  const open = (s: Step) => { opened.cards.add(s); setPeek(null); setStep(s); };
  openRef.current = open;
  const who = DECALS.find((d) => d.id === look.decal), at = typeof point === 'number' ? session.map.spawns[me.team].ground[point] : undefined, sites = at ? siteWays(session, at) : [];
  const plainPaint = `#${liveryOf(def, session.map.climate, undefined, worn.paint).base.toString(16).padStart(6, '0')}`, paint = { background: muster.skin ? `url(${muster.skin}) center / cover ${plainPaint}` : plainPaint };
  const foes = at ? feeds.notes.filter((n) => n.foe).map((n) => Math.hypot(n.x - at.x, n.z - at.z)).filter((m) => m < SEEN_M) : [];
  const pick = (v: VehicleId) => { favourite.last[group] = v; setNuke(false); setError(null); setId(v); };
  const loadName = air ? 'Load' : 'Ammunition', spawnName = aloft ? 'Start' : 'Spawn', weak = !!mix && def.kind === 'ground' && weakLoad(def, mix), heavy = def.kind === 'air' ? def.weapons.filter((x) => (nuke ? x.kind === 'nuke' : stores === 'full' && x.mount === 'pylon') || (stores === 'guns' && x.mount !== 'pylon')) : [];
  const cards: Card[] = [
    { id: 'look', key: 2, name: 'Look', value: who?.name ?? 'plain', sub: air ? (who ? 'Picture on the nose' : 'No picture') : FOLIAGE_NAMES[worn.foliage], warn: false, seen: opened.cards.has('look'), media: <span className="swatch" style={paint}>{who && <img src={decalUrl(who.id)} alt="" draggable={false} />}</span> },
    { id: 'load', key: 3, name: loadName, value: mix ? `${total(mix)} of ${roomFor(def)}` : nuke ? 'one bomb' : def.kind === 'ground' ? 'as it is' : stores === 'full' ? 'full' : 'guns only', sub: weak ? 'Nothing for thick armour' : mix ? mixName(def as GroundDef, mix) : [...new Set(heavy.map((x) => x.name))].slice(0, 3).join(', '), warn: weak, seen: opened.cards.has('load'), media: mix && def.kind === 'ground' && <Shells def={def} mix={mix} /> },
    { id: 'spawn', key: 4, name: spawnName, value: typeof point === 'number' ? String(point + 1) : point === 'air' ? 'in the air' : 'airfield', sub: foes.length ? `Enemy seen ${metres(Math.min(...foes))} away` : at ? `${metres(sites[0].m)} to site ${sites[0].id}` : point === 'runway' ? 'You take off yourself' : 'At speed', warn: foes.length > 0, seen: opened.cards.has('spawn'), media: at && <MapPiece key={String(point)} session={session} at={at} /> },
  ];
  const titleOf: Record<Exclude<Step, 'vehicle' | 'team'>, string> = { look: 'Look', load: loadName, spawn: pointName(point), report: 'How you were lost' };
  return (
    <main className={`deploy${report ? ' from-dark' : ''}`}>
      <section className="garage" aria-label={w.sleds ? 'Choose a sled' : 'Choose a vehicle'}>
        <VehicleStep me={me} world={w} climate={session.map.climate} id={id} nuke={nuke} onPick={pick} onNuke={() => { setNuke(!nuke); setError(null); }} onPeek={setPeek} />
        {foot}
      </section>
      {step === 'vehicle' && <Cards key={`${def.id} ${String(point)}`} game={game} cards={cards} stage={stageBox} taken={report} onOpen={open} />}
      {step === 'vehicle' && feeds.ownDeath && <div className="lost"><Death game={game} own={feeds.ownDeath} full={false} onFull={() => setStep('report')} />{game.life.died && !escOpen && <Slow game={game} />}</div>}
      {step === 'vehicle' && peek && <aside className="peek"><Facts def={getDef(peek)} /></aside>}
      {step === 'load' && mix && def.kind === 'ground' && <Callouts key={def.id} game={game} def={def} mix={mix} />}
      {sides}
      {step !== 'vehicle' && step !== 'team' && (
        <Editor step={step} title={titleOf[step]} onBack={back} key={step}>
            {step === 'look' && <div className="dress" style={{ '--paint': paint.background } as CSSProperties}>{!air && <Bushes online={session.mode === 'online'} onPick={() => setClose(false)} />}<Coats def={def} onPick={() => setClose(false)} /><Pictures onPick={() => setClose(true)} /></div>}
            {step === 'load' && <LoadStep def={def} me={me} point={point} nuke={nuke} />}
            {step === 'spawn' && (
              <>
                <div className="spawn-words">
                  {sites.length > 0 ? <ul>{sites.map((z) => <li key={z.id}><i className={w.zones.find((q) => q.id === z.id)?.owner ?? 'none'}>{z.id}</i><span>{session.map.zones.find((q) => q.id === z.id)?.label}</span><b>{metres(z.m)}</b></li>)}</ul> : <p>{point === 'runway' ? 'You take off yourself. It costs less.' : 'You start in the air, at speed.'}</p>}
                  {foes.length > 0 && <p className="warn">Enemy seen {metres(Math.min(...foes))} from here.</p>}
                  <p className="note">{`${touch ? 'Tap' : pad ? 'Choose' : 'Click'} a ${aloft ? 'start' : 'spawn'} on the map.`}{feeds.notes.some((n) => n.foe) && ' The marks show where your team has seen the enemy.'}</p>
                </div>
                <DeployMap game={game} session={session} team={me.team} air={aloft} point={point} blocked={(p) => (wait > 0 ? null : spawnError(w, session.map, me.id, def.id, { ...opts, point: p }))} onPoint={(p) => { setError(null); setSpot(p); }} />
              </>
            )}
            {step === 'report' && feeds.ownDeath && <Death game={game} own={feeds.ownDeath} full />}
        </Editor>
      )}
      {step === 'look' && who && <p className="who">{who.kind === 'crew' && <img src={portraitUrl(who.id)} alt="" draggable={false} />}<span><b>{who.name}</b>{who.role}. {who.blurb}</span></p>}
      <footer className="launch">
        <div onMouseEnter={() => setPeek(def.id)} onMouseLeave={() => setPeek(null)}><h2>{nuke ? 'Nuclear strike' : def.name}</h2><p>{cost ? `${cost} of your ${Math.floor(me.sp)} points` : 'Free'}</p></div>
        {fresh && (session as NetSession).offers && <Btn kind="line" onClick={() => { setStep('vehicle'); setFresh(false); }}>Take over a bot's vehicle</Btn>}
        {game.life.died && <Btn kind="line" disabled={!game.life.canRide} onClick={() => game.rideAlong()}>{!touch && <kbd>{either(codeLabel('KeyR'), 'X')}</kbd>} Ride along</Btn>}
        <div className="launch-go"><button type="button" className={`go ${wait > 0 ? 'wait' : ''}`} disabled={blocked} onMouseEnter={() => uiSound('hover')} onClick={deploy}>{wait > 0 ? `Ready in ${Math.ceil(wait)}` : 'Deploy'}{pad && !blocked && <kbd>{either('', 'Y')}</kbd>}</button><p role="status">{wait > 0 ? '' : reason ?? ''}</p></div>
      </footer>
    </main>
  );
}
const same = (a: Mix, b: Mix) => a.length === b.length && a.every((n, i) => n === b[i]);
const mixName = (def: GroundDef, mix: Mix): string => (same(mix, fullMix(def)) ? 'Every rack full' : same(mix, lightMix(def)) ? 'Light, the safe racks first' : 'Your own mix');
