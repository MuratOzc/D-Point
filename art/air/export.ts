// node art/air/export.ts <out dir> [ids]: writes the painted triangles and panel lines of the aircraft for bake.py.
import { mkdirSync, writeFileSync } from 'node:fs';
import type * as THREE from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { AirId } from '../../src/core/types/ids.ts';
import { AIR_IDS, getAir } from '../../src/content/index.ts';
import type { AirModel } from '../../src/view/vehicles/air/build.ts';
import { AIR_MODELS } from '../../src/view/vehicles/air/index.ts';
import { Plan } from './plan.ts';
import { PLANS } from './plans.ts';

const [out = 'out', ...want] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const id of (want.length ? want : [...AIR_IDS.ww2, ...AIR_IDS.modern]) as AirId[]) {
  const model = (AIR_MODELS[id] as unknown as (d: AirDef) => AirModel)(getAir(id)), skin: number[] = [], solid: number[] = [];
  const take = (parts: ReadonlyMap<string, THREE.BufferGeometry>, at: readonly number[], shown: boolean): void => parts.forEach((g, mat) => {
    const p = g.getAttribute('position').array, n = g.getAttribute('normal').array, s = mat === 'paint' ? g.getAttribute('surf').array : null, ix = g.index!.array;
    for (let i = 0; i < ix.length; i += 3) {
      const k = [ix[i]!, ix[i + 1]!, ix[i + 2]!], v = k.map((j) => [p[j * 3]! + at[0]!, p[j * 3 + 1]! + at[1]!, p[j * 3 + 2]! + at[2]!]);
      if (s && s[k[0]!]! > 0) skin.push(s[k[0]!]!, ...v.flatMap((q, j) => [...q, n[k[j]! * 3]!, n[k[j]! * 3 + 1]!, n[k[j]! * 3 + 2]!]));
      else if (shown && (mat === 'paint' || mat === 'decal')) solid.push(...v.flat());
    }
  });
  take(model.groups.get('hull')! as never, [0, 0, 0], true);
  for (const n of model.nodes ?? []) take(n.parts as never, n.pivot, false);
  const plan = new Plan();
  PLANS[id](plan);
  writeFileSync(`${out}/${id}.skin.bin`, new Float32Array(skin));
  writeFileSync(`${out}/${id}.solid.bin`, new Float32Array(solid));
  writeFileSync(`${out}/${id}.json`, JSON.stringify({ surfaces: model.surfaces, lines: plan.lines }));
  console.log(id, skin.length / 19, 'skin triangles', plan.lines.length, 'lines', model.surfaces.map((s) => s.name).join(' '));
}
