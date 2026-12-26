import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { DeathCause } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { getDef, roster } from '../../content/index.ts';
import { airTraits } from '../../content/traits.ts';
import { racksOf } from '../../battle/ammo.ts';
import type { Game } from '../../play/Game.ts';
import type { OwnDeath } from '../../play/hud/feeds.ts';
import { CLASS_NAME } from '../../play/hud/glyphs.ts';
import { hitDetail } from '../../play/hud/panels.ts';
import { shown } from '../../play/store.ts';
import { penAt } from '../../battle/ballistics.ts';
import { mainGun } from '../../battle/match/index.ts';
import { TICKET_LOSS } from '../../battle/match/consts.ts';
import { freeRoam } from '../../battle/match/size.ts';
import { faces } from '../garage/armour.ts';
import { Mark, uiSound, useStore } from '../parts.tsx';

const LOST_BY: Record<DeathCause, string> = {
  ammo: 'Your ammunition blew up', crew: 'Your crew was knocked out', fire: 'Your vehicle burned out', overpressure: 'Crushed by a blast', crash: 'You crashed', breakup: 'Your aircraft broke up in the air', nuke: 'Lost to the nuclear strike', bailout: 'You left the vehicle', drowned: 'Your vehicle drowned', fuel: 'Your fuel exploded',
};
interface Line { name: string; value: string; n: number; }
function lines(d: VehicleDef): Line[] {
  if (d.kind === 'air') {
    const fast = Math.round(d.vne * 3.6), turn = Math.round(d.cornerMs * 3.6);
    const turning: Line = d.rotor ? { name: 'Top speed', value: `${Math.round(airTraits(d.id)!.topSpeed * 3.6)} km/h`, n: 0 } : { name: 'Turns best at', value: `${turn} km/h`, n: turn };
    return [{ name: 'Dive limit', value: `${fast} km/h`, n: fast }, turning, { name: 'Roll', value: `${d.rates.rollDegS}° a second`, n: d.rates.rollDegS }, { name: 'Flares', value: d.flares ? String(d.flares) : 'none', n: d.flares }];
  }
  const w = d.weapons[mainGun(d)], pen = Math.max(...w.ammo.map((a) => penAt(a.shell, 500))), front = Math.max(0, ...faces(d).filter((f) => f.name.endsWith('front')).map((f) => f.ke)), hot = racksOf(d).filter((r) => r.risk === 'exposed').length;
  return [
    { name: 'Gun, plate at 500 m', value: `${Math.round(pen)} mm`, n: pen }, { name: 'Front armour', value: `${Math.round(front)} mm`, n: front },
    w.rpm ? { name: 'Rate of fire', value: `${w.rpm} a minute`, n: w.rpm } : { name: 'Reload', value: `${w.reloadS} s`, n: 60 / w.reloadS },
    { name: 'Top speed', value: `${d.topKmh} km/h`, n: d.topKmh }, { name: 'Engine', value: `${(d.powerHp / d.massT).toFixed(0)} hp per tonne`, n: d.powerHp / d.massT },
    { name: 'Exposed racks', value: hot ? `${hot} of ${racksOf(d).length}` : 'none', n: 0 },
  ];
}
export function Facts({ def }: { def: VehicleDef }) {
  const rows = useMemo(() => {
    const peers = roster(def.era).filter((d) => d.kind === def.kind).map(lines);
    return lines(def).map((l) => ({ ...l, f: l.n / Math.max(1e-6, ...peers.map((p) => p.find((q) => q.name === l.name)?.n ?? 0)) }));
  }, [def]);
  const own = def.tips.find((t) => !t.startsWith('Against it'));
  return (
    <section className="plate">
      <header><h2>{def.name}</h2><p><Mark cls={def.cls} />{CLASS_NAME[def.cls]}, {def.nation}</p></header>
      <dl className="gauge">{rows.map((r) => <div key={r.name} style={{ '--f': r.f } as CSSProperties}><dt>{r.name}</dt><dd>{r.value}</dd></div>)}</dl>
      {own && <p className="advice">{own}</p>}
    </section>
  );
}
export function Death({ game, own, full, onFull }: { game: Game; own: OwnDeath; full: boolean; onFull?: () => void }) {
  const { lastDeath: hit, filmed } = useStore(), box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!hit) return;
    const el = box.current!, cv = game.replay.canvas, place = () => { const r = el.getBoundingClientRect(); for (const [k, v] of [['left', r.left], ['top', r.top], ['width', r.width], ['height', r.height]] as const) cv.style.setProperty(`--hc-${k}`, `${v}px`); };
    place();
    const o = new ResizeObserver(place);
    o.observe(el);
    addEventListener('resize', place);
    game.playDeathReplay();
    return () => { o.disconnect(); removeEventListener('resize', place); game.replay.stop(); };
  }, [game, hit, full]);
  const d = hit ? hitDetail(hit) : null, foe = own.killerDef ? getDef(own.killerDef) : null;
  const result = own.cause === 'crew' ? 'The whole crew was knocked out' : LOST_BY[own.cause], cam = filmed && <button type="button" className="watch" onClick={() => game.playKillCam()}>Watch the kill cam</button>;
  return (
    <section className={`death ${full ? 'death-full' : ''}`}>
      {hit && <div className="replay" ref={box} />}
      <div className="death-words">
        <h2>{own.killer ? <>Destroyed by <span className={own.killerTeam ?? ''}>{shown(own.killer)}</span></> : own.leftArea ? 'You left the battle area' : result}</h2>
        {own.killer && <p className="with">{[foe?.short, hit?.shell || own.weapon, hit && hit.distM > 0 && `${Math.round(hit.distM)} m`].filter(Boolean).join(', ')}</p>}
        {own.killer && <p className="how">{result}</p>}
        {full && (d?.plate || d?.parts) && <p className="note">{[d.plate, d.parts].filter(Boolean).map((t) => `${t}.`).join(' ')}</p>}
        {full && !freeRoam(game.session!.world) && <p className="note">It cost your team {TICKET_LOSS[getDef(own.def).cls]} tickets.</p>}
        <p className="death-more">{cam}{!full && hit && <button type="button" className="watch" onClick={() => { uiSound('tab'); onFull!(); }}>Look closer</button>}</p>
      </div>
    </section>
  );
}
