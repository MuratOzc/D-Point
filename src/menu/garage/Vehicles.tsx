import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { holdPicture } from '../start/pictures.ts';
import { fielded, getDef, picked } from '../../content/index.ts';
import type { Era, VehicleId } from '../../core/types/ids.ts';
import type { Game } from '../../play/Game.ts';
import type { Hangar, HangarLegend, HangarMode, HangarPick } from '../../view/scenes/hangar.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { Board, KindIcon, Opt, Screen, Tabs, Top, hands, kindName, kindOf, usePhone } from '../look/parts.tsx';
import { useStore } from '../parts.tsx';
import { ERA_NAME } from '../words.ts';
import { Facts } from './Facts.tsx';
import { Rounds, Verdict } from './Hit.tsx';
import { roundsOf } from './measure.ts';
import { Rack } from './Rack.tsx';
import { Stats } from './Stats.tsx';
import { Strip, type Tool } from './Strip.tsx';
import { useKeysHeld } from './held.ts';
import './garage.css';

const TOOLS: { id: Tool; name: string; mode: HangarMode; gap?: boolean }[] = [
  { id: 'stats', name: 'Stats', mode: 'showcase' }, { id: 'paint', name: 'Paint', mode: 'showcase' }, { id: 'badge', name: 'Badge', mode: 'showcase' }, { id: 'crew', name: 'Crew', mode: 'showcase' }, { id: 'bush', name: 'Bushes', mode: 'showcase' },
  { id: 'armour', name: 'Armour', mode: 'armor', gap: true }, { id: 'xray', name: 'X-ray', mode: 'xray' }, { id: 'hit', name: 'Hit test', mode: 'protection' },
];
const FIRST: Record<Era, { shown: VehicleId; by: VehicleId; dist: number }> = { ww2: { shown: 'tiger1', by: 'panzer4h', dist: 500 }, modern: { shown: 't90m', by: 'leopard2a7', dist: 1500 } };
const TURN_PX = 620, CLOSER = 90, AIM = { x: 0.6, y: 1 }, NEAR = 0.55;
const FRAME: Record<'wide' | 'phone', Record<'stats' | 'look' | 'plan' | 'hit', readonly [x: number, y: number, room: number]>> = {
  wide: { stats: [0.09, -0.07, 1], look: [0.09, -0.1, 0.95], plan: [0.09, -0.08, 0.58], hit: [0.08, -0.02, 0.55] },
  phone: { stats: [0.03, -0.05, 0.75], look: [0.17, -0.15, 0.95], plan: [0.17, -0.1, 0.62], hit: [0.045, -0.03, 0.44] },
};
const HOME = [-36, 6, 0.93] as const, PLAIN_SIDE = [-74, 5, 0.84] as const, B2_TOP = [-150, 26, 0.7] as const;
type Plate = 'target' | 'by';

function Tip({ pick, along }: { pick: HangarPick; along: boolean }) {
  const mm = Math.round(pick.thicknessMm);
  return <div className="tip hold">{pick.plate}{mm > 0 && <>, {mm} mm<small>From here {along && `${Math.round(pick.effectiveMm)} mm, `}at {Math.round(pick.angleDeg)}°</small></>}</div>;
}
export function Vehicles({ game, hangar, id, onPick, onBack }: { game: Game; hangar: Hangar | null; id: VehicleId; onPick: (id: VehicleId) => void; onBack: () => void }) {
  const { solo } = useStore(), ph = usePhone(), def = getDef(fielded(id, mapInfo(solo.map).climate)), { era } = def, own = picked(id);
  const [tool, setTool] = useState<Tool>('stats'), { mode } = TOOLS.find((t) => t.id === tool)!, hit = tool === 'hit', [facts, setFacts] = useState(false);
  const [plate, setPlate] = useState<Plate>('by'), [byId, setBy] = useState<VehicleId>(FIRST[era].by), by = getDef(getDef(byId).era === era ? byId : FIRST[era].by), list = useMemo(() => roundsOf(by), [by]);
  const [shellId, setShell] = useState<string | null>(null), shell = list.find((s) => s.id === shellId) ?? list[0], [dist, setDist] = useState(FIRST[era].dist);
  const [pick, setPick] = useState<HangarPick | null>(null), [along, setAlong] = useState(false), [legend, setLegend] = useState<HangarLegend | null>(null), close = useRef(false);

  useEffect(() => holdPicture('desert'), []);
  useEffect(() => { setPick(null); hangar?.setMode(mode); }, [hangar, mode, id]);
  useEffect(() => { hangar?.setMeasure(along ? 'effective' : 'nominal'); return () => hangar?.setMeasure('nominal'); }, [hangar, along]);
  useEffect(() => { if (hit) hangar?.setThreat(shell, dist); setLegend(hangar?.getLegend() ?? null); }, [hangar, hit, mode, shell, dist, id, along]);
  useEffect(() => { const [x, y, room] = FRAME[ph ? 'phone' : 'wide'][tool === 'stats' || hit ? tool : mode === 'showcase' ? 'look' : 'plan']; hangar?.setOffset(x, y, room); }, [hangar, ph, mode, tool, hit]);
  useEffect(() => { document.querySelector('.s-vehicles .tools .on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [tool]);
  useEffect(() => { if (!hangar) return; hangar.onPick = setPick; return () => { hangar.onPick = null; }; }, [hangar]);
  useEffect(() => { if (tool !== 'badge' && tool !== 'crew') return; const [yaw, pitch, zoom] = own === 'b2' ? B2_TOP : PLAIN_SIDE; hangar?.view(yaw, pitch, zoom); return () => hangar?.view(...HOME); }, [hangar, tool, own]);

  const choose = useCallback((v: VehicleId) => { if (hit && plate === 'by') { setBy(v); setShell(null); } else onPick(v); }, [hit, plate, onPick]);
  const change = (e: Era) => { if (e === era) return; onPick(FIRST[e].shown); setBy(FIRST[e].by); setShell(null); setDist(FIRST[e].dist); };
  const open = (t: Tool) => { setTool(t); if (t !== 'hit') setPlate('by'); };
  const marked = hit && plate === 'by' ? by.id : own;
  const turnTo = (by1: 1 | -1, round?: boolean) => {
    if (hit) setPlate(round ? (plate === 'by' ? 'target' : 'by') : by1 < 0 ? 'target' : 'by'); else change(round ? (era === 'ww2' ? 'modern' : 'ww2') : by1 < 0 ? 'ww2' : 'modern');
    requestAnimationFrame(() => { const on = document.querySelector<HTMLElement>('.s-vehicles .vh.on'); if (on?.dataset.k) hands.putOn(on.dataset.k); });
  };
  const aim = (x: number, y: number) => { if (hangar) hangar.hits.move(hangar.hits.x + x * AIM.x, hangar.hits.y + y * AIM.y); };
  useKeysHeld('vehicles', (x, y, dt) => { if (hit) aim(x * dt * 0.55, y * dt * 0.55); else { if (x) hangar?.turn(-x * dt * TURN_PX, 0); if (y) hangar?.zoom(y * dt * 700); } });
  const go = () => { void game.startDrill(own); };

  return (
    <>
      <Screen name="vehicles" className={facts ? 'away' : ''} shades="ll r b" board={go} back={onBack} first={`[data-k="v-${marked}"]`} bump={(d) => { const i = TOOLS.findIndex((t) => t.id === tool) + d; if (TOOLS[i]) open(TOOLS[i].id); }} trig={turnTo}
        y={() => { close.current = !close.current; hangar?.zoomTo(close.current ? NEAR : 1); }} stick={(x, y) => hangar?.turn(x * TURN_PX, y * TURN_PX)} lstick={(x, y) => { if (!hit || !(x || y)) return false; aim(x, y); return true; }}>
        <Top title="Vehicles" />
        {hit
          ? <div className="plates">{([['target', 'Target', def.short], ['by', 'Shot by', by.short]] as const).map(([p, word, name]) => <Opt key={p} k={`plate-${p}`} g="plate" on={plate === p} onPick={() => setPlate(p)}><span className="dim">{word}</span>{name}</Opt>)}</div>
          : <Tabs g="era" className="eras" of={(['ww2', 'modern'] as const).map((e) => ({ id: e, name: ERA_NAME[e] }))} value={era} onPick={change} keys={['', 'LT', 'Tab', 'RT']} />}
        <Rack era={era} value={marked} other={hit ? (plate === 'by' ? own : by.id) : undefined} otherIs={plate === 'by' ? 'Target' : 'Shoots'} onPick={choose} />
        <div className={`vi sh in2 ${hit ? 'hitv' : ''}`}><h1>{def.short}</h1><p className="cl"><KindIcon kind={kindOf(def)} />{kindName(def)}</p><p className="pts">{def.cost} points</p></div>
        {tool === 'stats' && <Stats def={def} onFacts={() => setFacts(true)} />}
        {hit && hangar && <Verdict hangar={hangar} />}
        {hit && <Rounds by={by} list={list} value={shell} dist={dist} era={era} onRound={(s) => setShell(s.id)} onDist={setDist} />}
        {pick && (tool === 'armour' || tool === 'xray') && <Tip pick={pick} along={along} />}
        <Strip tool={tool} def={def} legend={legend} along={along} onAlong={setAlong} />
        <Tabs g="tool" className="tools scroll" of={TOOLS} value={tool} onPick={open} keys={['Q', 'LB', 'E', 'RB']} />
        <Board>Test drive</Board>
      </Screen>
      {facts && <Facts def={def} onBack={() => setFacts(false)} />}
    </>
  );
}
