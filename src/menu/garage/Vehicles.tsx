import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { IMAGERS } from '../../content/imagers.ts';
import { fielded, getDef, isJoke, roster } from '../../content/index.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { CLASS_NAME } from '../../play/hud/glyphs.ts';
import { onPhone, touching } from '../../play/input/touching.ts';
import { SHELL_KIND } from '../../play/hud/status.ts';
import type { Hangar, HangarLegend, HangarMode, HangarPick } from '../../view/scenes/hangar.ts';
import { penAt } from '../../battle/ballistics.ts';
import { BLOCS } from '../../content/blocs.ts';
import { airTraits } from '../../content/traits.ts';
import { faces } from './armour.ts';
import { useArrows } from '../arrows.ts';
import { Country } from '../start/Countries.tsx';
import { inOrder, landOf } from '../deploy/order.ts';
import { Look } from './Look.tsx';
import { Choice, Head, Slider, uiSound, useEscape, useStore } from '../parts.tsx';
import { Silhouette } from '../Silhouette.tsx';
import { ERA_NAME } from '../words.ts';

const MODES: { id: HangarMode; name: string; note: string; touch?: string }[] = [
  { id: 'showcase', name: 'Showcase', note: 'Drag to turn, wheel to move closer.', touch: 'Drag to turn, two fingers to move closer.' },
  { id: 'armor', name: 'Armour', note: 'Thicker plates are drawn darker. Point at one to read it.', touch: 'Thicker plates are drawn darker. Tap one to read it.' },
  { id: 'xray', name: 'X-ray', note: 'Crew, ammunition and machinery behind the plates.' },
  { id: 'protection', name: 'Protection', note: 'Point at the vehicle to see whether the chosen round goes through.', touch: 'Tap the vehicle to see whether the chosen round goes through.' },
];
const PAD_NOTE: Partial<Record<HangarMode, string>> = { showcase: 'The right stick turns it, the triggers move closer.', armor: 'Thicker plates are drawn darker. The right stick brings one to the middle to read it.', protection: 'The right stick turns it. What stands in the middle is tested against the round.' };
const mm = (v: number) => String(Math.round(v));
const RANGES = [100, 500, 1000, 2000];

function Gun({ w }: { w: WeaponDef }) {
  const rate = w.rpm ? `${w.rpm} rounds a minute` : `${w.reloadS} s reload`, kinetic = w.ammo.some((a) => a.shell.pen.length > 0);
  return (
    <section>
      <h3>{w.name}</h3>
      <p className="note">{rate}{w.magazine && w.magazine > 1 ? `, ${w.magazine} before reloading` : ''}</p>
      {kinetic && (
        <table className="pen">
          <thead><tr><th>Penetration, mm</th>{RANGES.map((r) => <th key={r} className="num">{r} m</th>)}</tr></thead>
          <tbody>{w.ammo.map((a) => (
            <tr key={a.shell.id}><th scope="row">{a.shell.name}<span>{a.shell.type}, {SHELL_KIND[a.shell.type]}, {Math.round(a.shell.velocity)} m/s</span></th>{RANGES.map((r) => <td key={r} className="num">{mm(penAt(a.shell, r))}</td>)}</tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}
function Facts({ def, onDone }: { def: VehicleDef; onDone: () => void }) {
  const rows: [string, string][] = def.kind === 'ground' ? [
    ['Weight', `${def.massT} t`], ['Engine', `${def.powerHp} hp, ${(def.powerHp / def.massT).toFixed(1)} per tonne`], ['Top speed', `${def.topKmh} km/h, ${def.reverseKmh} in reverse`],
    ['Turret', def.airscrew ? `None. The gun ring turns ${def.turret.yawLimit![1]}° each way` : def.turret.yawLimit ? `Fixed, ${def.turret.yawLimit[1] - def.turret.yawLimit[0]}° arc` : `${def.turret.traverseDegS}° a second`], ['Gun elevation', `${def.gun.elevMin}° to +${def.gun.elevMax}°`],
    ['Stabiliser', { none: 'None, stop to shoot', vertical: 'Vertical only', full: 'Fires on the move' }[def.gun.stabilizer]],
    ['Sight', `${def.optics.zooms.join('× and ')}×${def.optics.lrf ? ', laser' : ''}`],
    ...(def.optics.thermal ? [['Thermal imager', `${IMAGERS[def.optics.thermal].cols} × ${IMAGERS[def.optics.thermal].rows}, ${IMAGERS[def.optics.thermal].label}`] as [string, string]] : []),
  ] : [
    ['Weight', `${(def.massKg / 1000).toFixed(1)} t`], ['Never exceed', `${Math.round(def.vne * 3.6)} km/h`], ...(def.rotor ? [['Top speed', `${Math.round(airTraits(def.id)!.topSpeed * 3.6)} km/h`]] as [string, string][] : [['Best turning speed', `${Math.round(def.cornerMs * 3.6)} km/h`], ['Stalls below', `${Math.round(def.stallMs * 3.6)} km/h`]] as [string, string][]),
    ['Roll', `${def.rates.rollDegS}° a second`], ['Load limit', `${def.gLimit[1]} g`], ['Flares', def.flares ? String(def.flares) : 'None'],
  ];
  const arm = def.kind === 'ground' ? faces(def) : [], split = arm.some((f) => Math.abs(f.ke - f.ce) > 5);
  const guns = def.weapons.filter((w) => w.kind !== 'mg' || def.kind === 'air').filter((w, i, l) => l.findIndex((x) => x.name === w.name) === i);
  return (
    <aside className="facts float" aria-label={`${def.name} facts`}>
      <header><h2>Facts</h2><button type="button" className="done" onClick={onDone}>Done</button></header>
      <div className="facts-body" tabIndex={0}>
      {def.blurb && <p className="blurb">{def.blurb}</p>}
      <section><h3>Mobility</h3><dl className="spec">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
      {guns.map((w) => <Gun key={w.id} w={w} />)}
      {arm.length > 0 && (
        <section>
          <h3>Armour</h3>
          <table className="pen">
            <thead><tr><th>Main plate, mm</th><th className="num">Thick</th><th className="num">Slope</th><th className="num">{split ? 'Shot' : 'Effective'}</th>{split && <th className="num">Charge</th>}</tr></thead>
            <tbody>{arm.map((f) => <tr key={f.name}><th scope="row">{f.name}</th><td className="num">{mm(f.mm)}</td><td className="num">{mm(f.slope)}°</td><td className="num">{mm(f.ke)}</td>{split && <td className="num">{mm(f.ce)}</td>}</tr>)}</tbody>
          </table>
        </section>
      )}
      {def.tips.length > 0 && <section><h3>How to use it</h3><ul className="tips">{def.tips.map((t) => <li key={t}>{t}</li>)}</ul></section>}
      </div>
    </aside>
  );
}
const pointer = { x: 0, y: 0 };
addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, true);
function Pick({ pick, threat }: { pick: HangarPick; threat: boolean }) {
  const [at, setAt] = useState(pointer);
  useEffect(() => {
    const on = () => setAt({ ...pointer });
    addEventListener('pointermove', on);
    return () => removeEventListener('pointermove', on);
  }, []);
  const flip = at.x > innerWidth * 0.6, c = Math.round(pick.chance * 100);
  return (
    <div className={`pick ${flip ? 'flip' : ''}`} style={{ left: at.x, top: at.y }}>
      <b>{pick.plate}</b>
      {pick.thicknessMm > 0 && <p>{mm(pick.thicknessMm)} mm at {mm(pick.angleDeg)}°, {mm(pick.effectiveMm)} mm effective</p>}
      {threat && <p className="verdict">{c >= 85 ? 'Goes through' : c <= 15 ? 'Holds' : `Goes through ${c} % of the time`}<span>round has {mm(pick.penMm)} mm</span></p>}
      {pick.behind.length > 0 && <p className="behind">Behind it: {pick.behind.slice(0, 4).join(', ').toLowerCase()}</p>}
    </div>
  );
}
function Legend({ hangar, legend, onChange }: { hangar: Hangar; legend: HangarLegend; onChange: () => void }) {
  const [along, setAlong] = useState(false), pickMeasure = (v: boolean) => { setAlong(v); hangar.setMeasure(v ? 'effective' : 'nominal'); onChange(); };
  useEffect(() => () => hangar.setMeasure('nominal'), [hangar]);
  return (
    <div className="legend">
      {legend.mode === 'armor'
        ? <p>{([[false, 'As built, mm'], [true, 'Along your view, mm']] as const).map(([v, name]) => <button key={name} type="button" className={along === v ? 'on' : ''} aria-pressed={along === v} onClick={() => pickMeasure(v)}>{name}</button>)}</p>
        : <p>{legend.title}{legend.unit && `, ${legend.unit}`}</p>}
      <ol className={legend.mode === 'xray' ? 'parts' : 'scale'}>{legend.stops.map((s) => <li key={s.label} style={{ '--c': s.color } as CSSProperties}>{s.label}</li>)}</ol>
    </div>
  );
}
const threats = (def: VehicleDef) => roster(def.era).filter((d) => d.id !== def.id && !isJoke(d) && d.weapons.some((w) => w.kind !== 'mg'));
const rounds = (d: VehicleDef) => { const seen = new Set<string>(); return d.weapons.filter((w) => w.kind !== 'mg' && w.kind !== 'nuke').flatMap((w) => w.ammo.map((a) => a.shell)).filter((s) => !seen.has(s.id) && seen.add(s.id)); };

type Panel = 'look' | 'facts';
export function Vehicles({ hangar, id, onPick, onBack }: { hangar: Hangar | null; id: VehicleId; onPick: (id: VehicleId) => void; onBack: () => void }) {
  const { solo, pad, touch } = useStore(), climate = mapInfo(solo.map).climate, def = getDef(fielded(id, climate)), [mode, setMode] = useState<HangarMode>('showcase'), [pick, setPick] = useState<HangarPick | null>(null), foes = useMemo(() => threats(def), [def]);
  const [foeId, setFoe] = useState<VehicleId | null>(null), foe = foes.find((d) => d.id === foeId) ?? foes[0], list = useMemo(() => rounds(foe), [foe]), [panel, setPanel] = useState<Panel | null>(null);
  const [shellId, setShell] = useState<string | null>(null), shell = list.find((s) => s.id === shellId) ?? list[0], [dist, setDist] = useState(500), [legend, setLegend] = useState<HangarLegend | null>(null), box = useRef<HTMLDivElement>(null);
  const roll = inOrder(roster(def.era), true);
  useArrows(box);
  useEffect(() => { if (touching.on) box.current?.querySelector('.on')?.scrollIntoView({ block: 'center' }); }, [def.era]);
  useEscape(() => { if (panel) { uiSound('back'); setPanel(null); } else onBack(); });
  useEffect(() => { hangar?.setMode(mode); }, [hangar, mode, id]);
  useEffect(() => { if (onPhone()) hangar?.setOffset(panel === 'facts' ? -0.26 : panel || mode !== 'showcase' ? 0.24 : 0, 0, panel || mode !== 'showcase' ? 0.7 : undefined); else if (mode === 'showcase') hangar?.setOffset(panel === 'look' ? 0.22 : panel === 'facts' ? -0.2 : 0, 0); else hangar?.setOffset(panel === 'facts' ? 0 : 0.2, 0, 0.7); }, [hangar, panel, mode]);
  useEffect(() => { if (mode === 'protection') hangar?.setThreat(shell, dist); setLegend(hangar?.getLegend() ?? null); }, [hangar, mode, shell, dist, id]);
  useEffect(() => { if (!hangar) return; hangar.onPick = setPick; return () => { hangar.onPick = null; }; }, [hangar]);
  const toggle = (p: Panel) => { const next = panel === p ? null : p; uiSound(next ? 'tab' : 'back'); if (next === 'look') { setPick(null); setMode('showcase'); } setPanel(next); };
  return (
    <main className="vehicles">
      <div className="roster">
        <Head title="Vehicles" onBack={onBack} />
        <Choice label="Era" value={def.era} options={[{ id: 'ww2', name: ERA_NAME.ww2 }, { id: 'modern', name: ERA_NAME.modern }]} onChange={(e) => onPick(inOrder(roster(e), true)[0].id)} />
        <div className="roster-list" ref={box} tabIndex={-1} style={{ '--n': Math.max(...[0, 1].map((land) => roll.filter((d) => isJoke(d) || landOf(d) === land).length)) + 0.6 } as CSSProperties}>
          {BLOCS[def.era].map((bloc, land) => <section key={bloc}><h2><Country bloc={bloc} /></h2>{roll.filter((d) => isJoke(d) || landOf(d) === land).map((d, i, own) => <button key={d.id} type="button" className={`veh ${d.id === id ? 'on' : ''} ${d.kind === 'air' && own[i - 1]?.kind === 'ground' ? 'first-air' : ''}`} aria-pressed={d.id === id} title={`${CLASS_NAME[d.cls]}, ${d.nation}`} onClick={() => { uiSound('select'); onPick(d.id); }}><Silhouette def={getDef(fielded(d.id, climate))} /><span>{d.short}</span></button>)}</section>)}
        </div>
      </div>
      {panel === 'look' && <section className="look-panel float" aria-label="Look"><header><h2>Look</h2><button type="button" className="done" onClick={() => toggle('look')}>Done</button></header><Look def={def} onCrew={() => (id === 'b2' ? hangar?.view(-150, 26, 0.7) : hangar?.view(-74, 5, 0.84))} /></section>}
      {panel === 'facts' && <Facts def={def} onDone={() => toggle('facts')} />}
      {hangar && legend && mode !== 'showcase' && (
        <div className="view-box float">
          <Legend key={mode} hangar={hangar} legend={legend} onChange={() => setLegend(hangar.getLegend())} />
          {mode === 'protection' && (
            <div className="threat">
              <label className="field"><span>Shot by</span><select value={foe.id} onChange={(e) => { setFoe(e.target.value as VehicleId); setShell(null); }}>{foes.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
              <label className="field"><span>Round</span><select value={shell.id} onChange={(e) => setShell(e.target.value)}>{list.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.type})</option>)}</select></label>
              <Slider label="Distance" value={dist} min={50} max={2500} step={50} show={(v) => `${v} m, ${mm(penAt(shell, v))} mm`} onChange={setDist} />
            </div>
          )}
        </div>
      )}
      <footer className="view-bar">
        <div className="view-name"><h2>{def.name}</h2><p>{CLASS_NAME[def.cls]}, {def.nation}<br />{def.cost} points</p></div>
        <Choice label="View" value={mode} options={touch ? MODES.map((m) => ({ ...m, note: m.touch ?? m.note })) : pad ? MODES.map((m) => ({ ...m, note: PAD_NOTE[m.id] ?? m.note })) : MODES} onChange={(m) => { setPick(null); if (panel === 'look') setPanel(null); setMode(m); }} />
        <div className="view-more">{(['look', 'facts'] as const).map((p) => <button key={p} type="button" aria-expanded={panel === p} onMouseEnter={() => uiSound('hover')} onClick={() => toggle(p)}>{p === 'look' ? 'Look' : 'Facts'}</button>)}</div>
      </footer>
      {pick && (mode === 'armor' || mode === 'protection') && <Pick pick={pick} threat={mode === 'protection'} />}
    </main>
  );
}
