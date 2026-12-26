/** Openings that let machine-gun fire in: node tools/vehicle/leaks.mts <id>[,<id>...] [--n 6000] [--lid]. Fires 7.92 mm, .50 AP and .50 API from ten sides and names what was hurt inside, through which plates and where. --lid draws the hull from above: # plate, r roof, o ring, blank = hole. */
import { Vector3 } from 'three';
import { DEG, Rng } from '../../src/core/math.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { V3, VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { resolveHit, sweepVehicle } from '../../src/battle/damage/index.ts';
import { ctx, make } from '../../tests/helpers/damage-range.ts';

const args = process.argv.slice(2), take = (k: string): string | undefined => { const i = args.indexOf(k); return i < 0 ? undefined : args.splice(i, 2)[1]; }, lid = args.includes('--lid'), n = Number(take('--n') ?? 6000);
if (!args[0] || args[0].startsWith('--')) throw new Error('usage: node tools/vehicle/leaks.mts <id>[,<id>...] [--n 6000] [--lid]');
const INSIDE = new Set(['engine', 'radiator', 'fuel', 'ammo', 'transmission', 'breech', 'traverse', 'elevation']);
const SHELLS = [['7.92 mm', getDef('tiger1').weapons[1]!.ammo[0]!.shell], ['.50 AP', getDef('sherman76').weapons[2]!.ammo[0]!.shell], ['.50 API', getDef('p51d').weapons[0]!.ammo[0]!.shell]] as const;
const FROM = [['front', 0, 0], ['front, 20 up', 0, 20], ['front left', 30, 10], ['front right', 330, 10], ['left', 90, 0], ['right', 270, 0], ['rear', 180, 0], ['rear left', 150, 10], ['dive 20', 180, 20], ['dive 30', 180, 30]] as const;

function fire(def: GroundDef): void {
  const [w, h, l] = def.dims, reach = Math.max(w, l) * 0.55;
  let clean = true;
  for (const [name, shell] of SHELLS) for (const [side, yaw, up] of FROM) {
    const a = yaw * DEG, e = up * DEG, d = new Vector3(-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)), rng = new Rng(3), seen = new Map<string, [number, string]>();
    let bad = 0, hits = 0;
    for (let i = 0; i < n; i++) {
      const v = make(def), aim = new Vector3(rng.range(-reach, reach), rng.range(0.1, h), rng.range(-reach, reach)), from = aim.clone().addScaledVector(d, -14), t = sweepVehicle(v, def, from, aim.addScaledVector(d, 14));
      if (t < 0) continue;
      const r = resolveHit(v, def, shell, from.addScaledVector(d, t), d.clone().multiplyScalar(shell.velocity * 0.9), ctx(rng, 200));
      if (!r) continue;
      hits++;
      const hurt = [...def.modules.filter((m, k) => INSIDE.has(m.type) && v.modules[k]!.hp < v.modules[k]!.max).map((m) => m.id), ...v.crew.flatMap((c, k) => (c.hp < c.max ? [def.crew[k]!.id] : []))];
      if (!hurt.length) continue;
      bad++;
      const key = `${hurt[0]} through ${r.plates.map((p) => p.plateId).join(' > ') || 'no plate at all'}`, old = seen.get(key);
      seen.set(key, [(old?.[0] ?? 0) + 1, old?.[1] ?? r.entry.map((x: number) => x.toFixed(2)).join(', ')]);
    }
    if (!bad) continue;
    clean = false;
    console.log(`${def.id} ${name} from ${side}: ${bad} of ${hits} hits`);
    for (const [k, [c, p]] of [...seen].sort((x, y) => y[1][0] - x[1][0]).slice(0, 5)) console.log(`    ${c} x ${k}, first at ${p}`);
  }
  if (clean) console.log(`${def.id}: nothing gets in`);
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function down(o: V3, a: V3, b: V3, c: V3): number {
  const d: V3 = [0, -1, 0], e1 = sub(b, a), e2 = sub(c, a), p = cross(d, e2), det = dot(e1, p);
  if (Math.abs(det) < 1e-12) return -1;
  const s = sub(o, a), u = dot(s, p) / det, q = cross(s, e1), v = dot(d, q) / det;
  return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? -1 : dot(e2, q) / det;
}
function draw(def: GroundDef): void {
  const plates = def.plates.filter((p) => p.group === 'hull' && p.material !== 'spaced'), [w, h, l] = def.dims, floor = h - def.turret.pivot[1] * 0.7;
  for (let z = l / 2; z > -l / 2; z -= 0.1) {
    let row = '';
    for (let x = w / 2; x > -w / 2; x -= 0.05) {
      let best = Infinity, id = '';
      for (const p of plates) for (let i = 1; i + 1 < p.verts.length; i++) { const t = down([x, h, z], p.verts[0]!, p.verts[i]!, p.verts[i + 1]!); if (t > 0 && t < best) { best = t; id = p.id; } }
      row += best > floor ? ' ' : id.startsWith('ring') ? 'o' : /roof/i.test(id) ? 'r' : '#';
    }
    console.log(z.toFixed(1).padStart(5), row);
  }
}
for (const id of args[0].split(',') as VehicleId[]) {
  const def = getDef(id);
  if (def.kind !== 'ground') throw new Error(`${id} is no ground vehicle`);
  if (lid) draw(def); else fire(def);
}
