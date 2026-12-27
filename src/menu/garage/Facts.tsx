import { penAt } from '../../battle/ballistics.ts';
import { IMAGERS } from '../../content/imagers.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { SHELL_KIND } from '../../play/hud/status.ts';
import { Screen, Top } from '../look/parts.tsx';
import { faces } from './armour.ts';
import { topSpeed } from './measure.ts';

const RANGES = [100, 500, 1000, 2000], mm = (v: number) => String(Math.round(v));
function Gun({ w }: { w: WeaponDef }) {
  const rate = w.rpm && w.kind !== 'atgm' ? `${w.rpm} rounds a minute` : `${w.reloadS} s reload`;
  return (
    <section>
      <h2>{w.name}</h2>
      <p className="dim">{rate}{w.magazine && w.magazine > 1 ? `, ${w.magazine} before reloading` : ''}</p>
      {w.ammo.some((a) => a.shell.pen.length > 0) && (
        <table>
          <thead><tr><th>Goes through, mm</th>{RANGES.map((r) => <th key={r}>{r} m</th>)}</tr></thead>
          <tbody>{w.ammo.map(({ shell: s }) => <tr key={s.id}><th scope="row">{s.name}<span>{s.type}, {SHELL_KIND[s.type]}, {Math.round(s.velocity)} m/s</span></th>{RANGES.map((r) => <td key={r}>{mm(penAt(s, r))}</td>)}</tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
function driving(def: VehicleDef): [string, string][] {
  if (def.kind === 'air') return [
    ['Weight', `${(def.massKg / 1000).toFixed(1)} t`], ['Never exceed', `${Math.round(def.vne * 3.6)} km/h`],
    ...(def.rotor ? [['Top speed', `${topSpeed(def)} km/h`]] : [['Best turning speed', `${Math.round(def.cornerMs * 3.6)} km/h`], ['Stalls below', `${Math.round(def.stallMs * 3.6)} km/h`]]) as [string, string][],
    ['Roll', `${def.rates.rollDegS}° a second`], ['Load limit', `${def.gLimit[1]} g`], ['Flares', def.flares ? String(def.flares) : 'None'],
  ];
  const { turret, gun, optics } = def, imager = optics.thermal ? IMAGERS[optics.thermal] : null;
  return [
    ['Weight', `${def.massT} t`], ['Engine', `${def.powerHp} hp, ${(def.powerHp / def.massT).toFixed(1)} per tonne`], ['Top speed', `${def.topKmh} km/h, ${def.reverseKmh} in reverse`],
    ['Turret', def.airscrew ? `None. The gun ring turns ${turret.yawLimit![1]}° each way` : turret.yawLimit ? `Fixed, ${turret.yawLimit[1] - turret.yawLimit[0]}° arc` : `${turret.traverseDegS}° a second`],
    ['Gun elevation', `${gun.elevMin}° to +${gun.elevMax}°`], ['Stabiliser', { none: 'None, stop to shoot', vertical: 'Vertical only', full: 'Fires on the move' }[gun.stabilizer]],
    ['Sight', `${optics.zooms.join('× and ')}×${optics.lrf ? ', laser' : ''}`], ...(imager ? [['Thermal imager', `${imager.cols} × ${imager.rows}, ${imager.label}`] as [string, string]] : []),
  ];
}
export function Facts({ def, onBack }: { def: VehicleDef; onBack: () => void }) {
  const plates = def.kind === 'ground' ? faces(def) : [], split = plates.some((f) => Math.abs(f.ke - f.ce) > 5);
  const guns = def.weapons.filter((w) => w.kind !== 'mg' || def.kind === 'air').filter((w, i, l) => l.findIndex((x) => x.name === w.name) === i);
  return (
    <Screen name="facts" over shades="a" back={onBack} live={false} first='[data-k="back"]'>
      <Top title={def.name} />
      <div className="fx scroll">
        <div>
          {def.blurb && <p className="bl">{def.blurb}</p>}
          <section><h2>{def.kind === 'air' ? 'Flying' : 'Driving'}</h2><dl>{driving(def).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></section>
          {def.tips.length > 0 && <section><h2>How to use it</h2><ul>{def.tips.map((t) => <li key={t}>{t}</li>)}</ul></section>}
        </div>
        <div>
          {guns.map((w) => <Gun key={w.id} w={w} />)}
          {plates.length > 0 && (
            <section>
              <h2>Armour</h2>
              <table>
                <thead><tr><th>Main plate, mm</th><th>Thick</th><th>Slope</th><th>{split ? 'Shot' : 'Effective'}</th>{split && <th>Charge</th>}</tr></thead>
                <tbody>{plates.map((f) => <tr key={f.name}><th scope="row">{f.name}</th><td>{mm(f.mm)}</td><td>{mm(f.slope)}°</td><td>{mm(f.ke)}</td>{split && <td>{mm(f.ce)}</td>}</tr>)}</tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </Screen>
  );
}
