import './solo.css';
import { useEffect, useState } from 'react';
import type { Era } from '../../core/types/ids.ts';
import type { BattleSize } from '../../core/types/lobby.ts';
import { SIDE_MAX, SIZES, sizeOf } from '../../battle/match/size.ts';
import type { Game } from '../../play/Game.ts';
import { store, type SoloSetup } from '../../play/store.ts';
import { MAPS, mapInfo } from '../../world/maps/list.ts';
import { weatherKinds, type WeatherChoice } from '../../world/weather.ts';
import { t } from '../../words/index.ts';
import { Board, Field, Icon, Key, Opt, Picture, Screen, Seg, Top, hands, usePhone, type Sign } from '../look/parts.tsx';
import { RowSlide, RowSwitch } from '../look/rows.tsx';
import { useStore } from '../parts.tsx';
import { DAYTIME, DIFFICULTY } from '../words.ts';
import { holdPicture, mapPicture, skyPicture } from './pictures.ts';

const SLED_MAP = 'snow', THUMB = { valley: 'morning', coast: 'morning', desert: 'afternoon', snow: 'afternoon', city: 'afternoon' } as const;
const SUN = [[4, 17], [6.500, 9.500], [12, 6], [17.500, 9.500], [20, 17]] as const;
const Sun = ({ at }: { at: number }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 20h22" /><path d="M4 17a8 11 0 0 1 16 0" strokeWidth="1.2" opacity=".55" /><circle className="f" cx={SUN[at]![0]} cy={SUN[at]![1]} r="3.200" /></svg>;
const Side = ({ n, side }: { n: number; side: string }) => <svg className={side} viewBox="0 0 144 11" preserveAspectRatio="xMinYMid meet" aria-hidden="true">{Array.from({ length: n }, (_, i) => <rect key={i} x={(i % 16) * 9} y={Math.floor(i / 16) * 6.5} width="6.500" height="4.300" fill="currentColor" />)}</svg>;
const people = (n: number) => String(n);

function More({ solo, set, onDone }: { solo: SoloSetup; set: (p: Partial<SoloSetup>) => void; onDone: () => void }) {
  const w = t().start.solo, sleds = (on: boolean) => set(on ? { sleds: true, map: SLED_MAP, home: solo.map } : { sleds: false, ...(solo.map === SLED_MAP && { map: solo.home ?? solo.map }) });
  return (
    <Screen name="solo-more" over shades="a" back={onDone} board={onDone} live={false}>
      <Top title={w.moreTitle} />
      <div className="more-rows">
        <RowSlide k="own" label={w.ownTeam} value={solo.own} min={1} max={SIDE_MAX} step={1} show={people} onChange={(own) => set({ own })} />
        <RowSlide k="foes" label={w.enemies} value={solo.foes} min={0} max={SIDE_MAX} step={1} show={people} onChange={(foes) => set({ foes })} />
        <RowSwitch k="countries" label={w.countries} value={solo.countries !== false} off={!!(solo.sleds || !solo.foes) && t().common.off} onChange={(countries) => set({ countries })} />
        <RowSwitch k="sleds" label={w.sledsOnly} value={!!solo.sleds} onChange={sleds} />
        {!solo.foes && <p className="sh">{w.freeVehicles}</p>}
      </div>
      <Board className="onto">{t().common.done}</Board>
    </Screen>
  );
}
export function Solo({ game, onEra }: { game: Game; onEra: (e: Era) => void }) {
  const { solo } = useStore(), ph = usePhone(), [more, setMore] = useState(false), set = (p: Partial<SoloSetup>): void => store.set({ solo: { ...store.get().solo, ...p } });
  const c = t().common, w = t().start.solo, map = mapInfo(solo.map), kinds: WeatherChoice[] = ['changing', ...weatherKinds(map.climate)], weather = kinds.includes(solo.weather) ? solo.weather : 'changing', moves = weather === 'changing';
  const size = sizeOf(solo.own, solo.foes) ?? null, sky = c.weather[weather], day = c.daytime[solo.daytime];
  useEffect(() => { const t = setTimeout(() => { for (const d of DAYTIME) new Image().src = skyPicture(solo.map, weather, d); }, 500); return () => clearTimeout(t); }, [solo.map, weather]);
  useEffect(() => holdPicture(solo.map), [solo.map]);
  const step = (by: number) => { const to = MAPS[(MAPS.findIndex((m) => m.id === solo.map) + by + MAPS.length) % MAPS.length]!; set({ map: to.id }); hands.putOn(`map-${to.id}`); };
  const start = () => { set({ weather }); void game.startSolo(); };
  return (
    <>
      <Picture src={skyPicture(solo.map, weather, solo.daytime)} />
      <Screen name="solo" shades="l r t b" first={`[data-k="map-${solo.map}"]`} hints={[['dpad', c.choose]]} board={start} back={() => store.set({ screen: 'menu' })} bump={step} y={() => setMore(true)}>
        <Top title={t().start.playSolo} />
        <div className="maps">{MAPS.map((m) => <Field key={m.id} k={`map-${m.id}`} g="map" className="mp" on={m.id === solo.map} onPick={() => set({ map: m.id })} style={{ backgroundImage: `url(${mapPicture(m.id, THUMB[m.id])})` }}><b className="sh">{c.maps[m.id]}</b></Field>)}</div>
        <div className="side in2">
          <section><h2 className="sh">{w.era}</h2><Seg<Era> g="era" value={solo.era} of={[{ id: 'ww2', name: ph ? c.ww2Short : c.eras.ww2, wide: 1.7 }, { id: 'modern', name: c.eras.modern }]} onPick={(era) => { set({ era }); onEra(era); }} /></section>
          <section><h2 className="sh">{w.teamSize}{!size && <em>{solo.foes ? w.versus(solo.own, solo.foes) : w.freeRoam}</em>}</h2><Seg<BattleSize> g="size" value={size} of={SIZES.map((n) => ({ id: n, name: w.versus(n, n) }))} onPick={(n) => set({ own: n, foes: n })} /><div className="marks"><Side n={solo.own} side="us" /><Side n={solo.foes} side="them" /></div></section>
          <section><h2 className="sh">{w.bots}</h2><Seg g="bots" className="four" value={solo.difficulty} of={DIFFICULTY.map((id) => ({ id, name: c.difficulty[id] }))} onPick={(difficulty) => set({ difficulty })} /></section>
          <section className="day"><h2 className="sh">{w.timeOfDay}<em>{moves ? w.movesOn : day}</em></h2><Seg g="time" value={moves ? null : solo.daytime} of={DAYTIME.map((id, i) => ({ id, name: <Sun at={i} />, label: c.daytime[id], off: moves }))} onPick={(daytime) => set({ daytime })} /></section>
        </div>
        <div className="wx in2"><h2 className="sh">{w.weather}<em>{sky}</em></h2><Seg g="wx" value={weather} of={kinds.map((id) => ({ id, label: c.weather[id], name: <><Icon name={id as Sign} /><span>{c.weather[id]}</span></> }))} onPick={(w) => set({ weather: w })} /></div>
        <Opt k="more" press className="more" onPick={() => setMore(true)}>{solo.sleds ? w.moreSleds : c.more}<Key k="" p="Y" /></Opt>
        <Board className="start">{w.start}</Board>
      </Screen>
      {more && <More solo={solo} set={set} onDone={() => setMore(false)} />}
    </>
  );
}
