import { penAt } from '../../battle/ballistics.ts';
import { IMAGERS } from '../../content/imagers.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { named, t } from '../../words/index.ts';
import { Screen, Top } from '../look/parts.tsx';
import { faces } from './armour.ts';
import { topSpeed } from './measure.ts';

const RANGES = [100, 500, 1000, 2000], mm = (v: number) => String(Math.round(v));
function Gun({ w }: { w: WeaponDef }) {
  const f = t().garage.facts, kind = t().common.shellKind;
  const rate = w.rpm && w.kind !== 'atgm' ? f.rpm(w.rpm) : f.reloadS(w.reloadS);
  return (
    <section>
      <h2>{named(w.name)}</h2>
      <p className="dim">{rate}{w.magazine && w.magazine > 1 ? f.magazine(w.magazine) : ''}</p>
      {w.ammo.some((a) => a.shell.pen.length > 0) && (
        <table>
          <thead><tr><th>{f.goesThroughMm}</th>{RANGES.map((r) => <th key={r}>{r} m</th>)}</tr></thead>
          <tbody>{w.ammo.map(({ shell: s }) => <tr key={s.id}><th scope="row">{named(s.name)}<span>{s.type}, {kind[s.type]}, {Math.round(s.velocity)} m/s</span></th>{RANGES.map((r) => <td key={r}>{mm(penAt(s, r))}</td>)}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
function driving(def: VehicleDef): [string, string][] {
  const f = t().garage.facts, kmh = named('km/h');
  if (def.kind === 'air') return [
    [f.weight, `${(def.massKg / 1000).toFixed(1)} t`], [f.neverExceed, `${Math.round(def.vne * 3.6)} ${kmh}`],
    ...(def.rotor ? [[f.topSpeed, `${topSpeed(def)} ${kmh}`]] : [[f.bestTurning, `${Math.round(def.cornerMs * 3.6)} ${kmh}`], [f.stallsBelow, `${Math.round(def.stallMs * 3.6)} ${kmh}`]]) as [string, string][],
    [f.roll, f.degPerSec(def.rates.rollDegS)], [f.loadLimit, `${def.gLimit[1]} g`], [f.flares, def.flares ? String(def.flares) : t().common.none],
  ];
  const { turret, gun, optics } = def, imager = optics.thermal ? IMAGERS[optics.thermal] : null;
  return [
    [f.weight, `${def.massT} t`], [f.engine, f.powerText(def.powerHp, (def.powerHp / def.massT).toFixed(1))], [f.topSpeed, f.speedText(def.topKmh, def.reverseKmh)],
    [f.turret, def.airscrew ? f.turretSled(turret.yawLimit![1]) : turret.yawLimit ? f.turretFixed(turret.yawLimit[1] - turret.yawLimit[0]) : f.degPerSec(turret.traverseDegS)],
    [f.gunElevation, f.elevation(gun.elevMin, gun.elevMax)], [f.stabiliser, { none: f.stabNone, vertical: f.stabVertical, full: f.stabFull }[gun.stabilizer]],
    [f.sight, f.sightText(optics.zooms, optics.lrf)], ...(imager ? [[f.thermalImager, `${imager.cols} × ${imager.rows}, ${named(imager.label)}`] as [string, string]] : []),
  ];
}
export function Facts({ def, onBack }: { def: VehicleDef; onBack: () => void }) {
  const f = t().garage.facts, plates = def.kind === 'ground' ? faces(def) : [], split = plates.some((p) => Math.abs(p.ke - p.ce) > 5);
  const guns = def.weapons.filter((w) => w.kind !== 'mg' || def.kind === 'air').filter((w, i, l) => l.findIndex((x) => x.name === w.name) === i);
  return (
    <Screen name="facts" over shades="a" back={onBack} live={false} first='[data-k="back"]'>
      <Top title={named(def.name)} />
      <div className="fx scroll">
        <div>
          {def.blurb && <p className="bl">{named(def.blurb)}</p>}
          <section><h2>{def.kind === 'air' ? f.flying : f.driving}</h2><dl>{driving(def).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
          {def.tips.length > 0 && <section><h2>{f.howToUse}</h2><ul>{def.tips.map((tip) => <li key={tip}>{named(tip)}</li>)}</ul></section>}
        </div>
        <div>
          {guns.map((w) => <Gun key={w.id} w={w} />)}
          {plates.length > 0 && (
            <section>
              <h2>{f.armour}</h2>
              <table>
                <thead><tr><th>{f.mainPlateMm}</th><th>{f.thick}</th><th>{f.slope}</th><th>{split ? f.shot : f.effective}</th>{split && <th>{f.charge}</th>}</tr></thead>
                <tbody>{plates.map((p) => <tr key={p.name}><th scope="row">{named(p.name)}</th><td>{mm(p.mm)}</td><td>{mm(p.slope)}°</td><td>{mm(p.ke)}</td>{split && <td>{mm(p.ce)}</td>}</tr>)}</tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </Screen>
  );
}
