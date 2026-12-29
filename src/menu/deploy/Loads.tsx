import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { asset } from '../../core/files.ts';
import { cleanMix, fullMix, lightMix, put, stepOf, total, type Mix } from '../../battle/ammo.ts';
import { isHeavyStore, mainGun, maxOf, needsStores } from '../../battle/match/index.ts';
import { gunArt, roundArt, storeArt, type ArtId } from '../../play/hud/pictures.ts';
import { named, t } from '../../words/index.ts';
import { Field, Notch, Seg } from '../look/parts.tsx';
import { uiSound } from '../parts.tsx';
import { loadOf, mixOf, setLoad, storesOf } from './load.ts';

type Preset = 'full' | 'light' | 'last';
const same = (a: Mix | null, b: Mix) => !!a && a.every((n, i) => n === b[i]);
export const Art = ({ id }: { id: ArtId }) => <img className="art" src={asset(`hud/${id}.webp`)} alt="" draggable={false} />;
const KIND = / (APFSDS|HEAT-FS|HE-FRAG|HEAT-MP|HESH|MPAT)$/;

function Rounds({ def }: { def: VehicleDef & { kind: 'ground' } }) {
  const l = t().deploy.loads, short = t().common.roundShort, gun = def.weapons[mainGun(def)], mix = mixOf(def)!, last = cleanMix(def, loadOf(def.id).last), of: Record<Preset, Mix | null> = { full: fullMix(def), light: lightMix(def), last };
  const value = (['last', 'light', 'full'] as const).find((p) => same(of[p], mix)) ?? null, set = (i: number, n: number) => { const next = put(def, mixOf(def)!, i, n); if (total(next) > 0 && !same(next, mixOf(def)!)) { uiSound('tick'); setLoad(def.id, { mix: next }); } };
  return (
    <>
      <Seg g="mix" of={[{ id: 'full', name: l.full }, { id: 'light', name: l.light }, { id: 'last', name: l.last, off: !last }]} value={value} onPick={(p: Preset) => setLoad(def.id, { mix: [...of[p]!] })} />
      {gun.ammo.map(({ shell }, i) => {
        const most = maxOf(def, i);
        return (
          <Field key={shell.id} k={`r${i}`} g="rounds" press className="rd" label={l.roundLabel(named(shell.name), mix[i], most)} lr={(by) => set(i, mix[i] + by * Math.max(stepOf(def), Math.round(most / 20)))}>
            <Art id={roundArt(gun, shell)} /><b>{named(shell.name.replace(KIND, ''))}</b><em>{short[shell.type as keyof typeof short]}</em><Notch at={mix[i] / Math.max(1, most)} onSlide={(f) => set(i, Math.round(f * most))} /><span className="q">{mix[i]}</span>
          </Field>
        );
      })}
    </>
  );
}
const artOf = (w: WeaponDef, def: VehicleDef): ArtId => (w.kind === 'mg' || w.kind === 'autocannon' || w.kind === 'cannon' ? gunArt(w) : storeArt(w, def.era));
function Stores({ def }: { def: VehicleDef & { kind: 'air' } }) {
  const l = t().deploy.loads, now = storesOf(def), seen = new Map<string, { w: WeaponDef; n: number }>();
  for (const w of def.weapons) if (w.kind !== 'nuke' && (now === 'full' || !isHeavyStore(w))) { const { name } = w.ammo[0].shell, n = total(w.ammo.map((a) => a.count)), known = seen.get(name); if (known) known.n += n; else if (n > 0) seen.set(name, { w, n }); }
  return (
    <>
      {!needsStores(def) && <Seg g="stores" of={[{ id: 'guns', name: l.gunsOnly }, { id: 'full', name: l.fullLoad }]} value={now} onPick={(stores: 'guns' | 'full') => setLoad(def.id, { stores })} />}
      {[...seen].map(([name, { w, n }]) => <div key={name} className="rd st"><Art id={artOf(w, def)} /><b>{named(name)}</b><span className="q">{n}</span></div>)}
    </>
  );
}
export function Loads({ def, open }: { def: VehicleDef; open: boolean }) {
  return <div className={`load in3 ${open ? '' : 'shutx'}`}>{def.kind === 'ground' ? <Rounds key={def.id} def={def} /> : <Stores def={def} />}</div>;
}
