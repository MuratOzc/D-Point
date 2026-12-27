import './solo.css';
import { useEffect, useState } from 'react';
import type { Era } from '../../core/types/ids.ts';
import type { BattleSize } from '../../core/types/lobby.ts';
import { SIDE_MAX, SIZES, sizeOf } from '../../battle/match/size.ts';
import type { Game } from '../../play/Game.ts';
import { store, type SoloSetup } from '../../play/store.ts';
import { MAPS, mapInfo } from '../../world/maps/list.ts';
import { weatherKinds, type WeatherChoice } from '../../world/weather.ts';
import { Board, Field, Icon, Key, Opt, Picture, Screen, Seg, Top, hands, usePhone, type Sign } from '../look/parts.tsx';
import { RowSlide, RowSwitch } from '../look/rows.tsx';
import { useStore } from '../parts.tsx';
import { DAYTIME, DIFFICULTY, WEATHER } from '../words.ts';
import { holdPicture, mapPicture, skyPicture } from './pictures.ts';

const SLED_MAP = 'snow', THUMB = { valley: 'morning', coast: 'morning', desert: 'afternoon', snow: 'afternoon', city: 'afternoon' } as const;
const SUN = [[4, 17], [6.500, 9.500], [12, 6], [17.500, 9.500], [20, 17]] as const;
const Sun = ({ at }: { at: number }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 20h22" /><path d="M4 17a8 11 0 0 1 16 0" strokeWidth="1.2" opacity=".55" /><circle className="f" cx={SUN[at]![0]} cy={SUN[at]![1]} r="3.200" /></svg>;
const Side = ({ n, side }: { n: number; side: string }) => <svg className={side} viewBox="0 0 144 11" preserveAspectRatio="xMinYMid meet" aria-hidden="true">{Array.from({ length: n }, (_, i) => <rect key={i} x={(i % 16) * 9} y={Math.floor(i / 16) * 6.5} width="6.500" height="4.300" fill="currentColor" />)}</svg>;
const people = (n: number) => String(n);

function More({ solo, set, onDone }: { solo: SoloSetup; set: (p: Partial<SoloSetup>) => void; onDone: () => void }) {
  const sleds = (on: boolean) => set(on ? { sleds: true, map: SLED_MAP, home: solo.map } : { sleds: false, ...(solo.map === SLED_MAP && { map: solo.home ?? solo.map }) });
  return (
    <Screen name="solo-more" over shades="a" back={onDone} board={onDone} live={false}>
      <Top title="More for this battle" />
      <div className="more-rows">
        <RowSlide k="own" label="Your team, with you" value={solo.own} min={1} max={SIDE_MAX} step={1} show={people} onChange={(own) => set({ own })} />
        <RowSlide k="foes" label="Enemies" value={solo.foes} min={0} max={SIDE_MAX} step={1} show={people} onChange={(foes) => set({ foes })} />
        <RowSwitch k="countries" label="Each side its own vehicles" value={solo.countries !== false} off={!!(solo.sleds || !solo.foes) && 'Off'} onChange={(countries) => set({ countries })} />
        <RowSwitch k="sleds" label="Sleds only" value={!!solo.sleds} onChange={sleds} />
        {!solo.foes && <p className="sh">Without enemies every vehicle is free.</p>}
      </div>
      <Board className="onto">Done</Board>
    </Screen>
  );
}
export function Solo({ game, onEra }: { game: Game; onEra: (e: Era) => void }) {
  const { solo } = useStore(), ph = usePhone(), [more, setMore] = useState(false), set = (p: Partial<SoloSetup>): void => store.set({ solo: { ...store.get().solo, ...p } });
  const map = mapInfo(solo.map), kinds: WeatherChoice[] = ['changing', ...weatherKinds(map.climate)], weather = kinds.includes(solo.weather) ? solo.weather : 'changing', moves = weather === 'changing';
  const size = sizeOf(solo.own, solo.foes) ?? null, sky = WEATHER.find((w) => w.id === weather)!.name, day = DAYTIME.find((d) => d.id === solo.daytime)!.name;
  useEffect(() => { const t = setTimeout(() => { for (const d of DAYTIME) new Image().src = skyPicture(solo.map, weather, d.id); }, 500); return () => clearTimeout(t); }, [solo.map, weather]);
  useEffect(() => holdPicture(solo.map), [solo.map]);
  const step = (by: number) => { const to = MAPS[(MAPS.findIndex((m) => m.id === solo.map) + by + MAPS.length) % MAPS.length]!; set({ map: to.id }); hands.putOn(`map-${to.id}`); };
  const start = () => { set({ weather }); void game.startSolo(); };
  return (
    <>
      <Picture src={skyPicture(solo.map, weather, solo.daytime)} />
      <Screen name="solo" shades="l r t b" first={`[data-k="map-${solo.map}"]`} hints={[['dpad', 'Choose']]} board={start} back={() => store.set({ screen: 'menu' })} bump={step} y={() => setMore(true)}>
        <Top title="Play solo" />
        <div className="maps">{MAPS.map((m) => <Field key={m.id} k={`map-${m.id}`} g="map" className="mp" on={m.id === solo.map} onPick={() => set({ map: m.id })} style={{ backgroundImage: `url(${mapPicture(m.id, THUMB[m.id])})` }}><b className="sh">{m.name}</b></Field>)}</div>
        <div className="side in2">
          <section><h2 className="sh">Era</h2><Seg<Era> g="era" value={solo.era} of={[{ id: 'ww2', name: ph ? 'World War II' : 'Second World War', wide: 1.7 }, { id: 'modern', name: 'Modern' }]} onPick={(era) => { set({ era }); onEra(era); }} /></section>
          <section><h2 className="sh">Team size{!size && <em>{solo.foes ? `${solo.own} v ${solo.foes}` : 'Free roam'}</em>}</h2><Seg<BattleSize> g="size" value={size} of={SIZES.map((n) => ({ id: n, name: `${n} v ${n}` }))} onPick={(n) => set({ own: n, foes: n })} /><div className="marks"><Side n={solo.own} side="us" /><Side n={solo.foes} side="them" /></div></section>
          <section><h2 className="sh">Bots</h2><Seg g="bots" className="four" value={solo.difficulty} of={DIFFICULTY.map(({ id, name }) => ({ id, name }))} onPick={(difficulty) => set({ difficulty })} /></section>
          <section className="day"><h2 className="sh">Time of day<em>{moves ? 'Moves on' : day}</em></h2><Seg g="time" value={moves ? null : solo.daytime} of={DAYTIME.map((d, i) => ({ id: d.id, name: <Sun at={i} />, label: d.name, off: moves }))} onPick={(daytime) => set({ daytime })} /></section>
        </div>
        <div className="wx in2"><h2 className="sh">Weather<em>{sky}</em></h2><Seg g="wx" value={weather} of={kinds.map((id) => ({ id, label: WEATHER.find((w) => w.id === id)!.name, name: <><Icon name={id as Sign} /><span>{WEATHER.find((w) => w.id === id)!.name}</span></> }))} onPick={(w) => set({ weather: w })} /></div>
        <Opt k="more" press className="more" onPick={() => setMore(true)}>{solo.sleds ? 'More: sleds only' : 'More'}<Key k="" p="Y" /></Opt>
        <Board className="start">Start</Board>
      </Screen>
      {more && <More solo={solo} set={set} onDone={() => setMore(false)} />}
    </>
  );
}
