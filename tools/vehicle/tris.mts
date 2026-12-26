/** Where the triangles of a model go: node tools/vehicle/tris.mts <id>[,<id>...] [--top 45]. Totals per group, and for the vehicles of 1939-45 on the ground every line of the model file that adds some. Limit with running gear: 66 000. */
import type { BufferGeometry } from 'three';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import type { PartGeo } from '../../src/view/vehicles/kit.ts';
import { trackLoop } from '../../src/view/vehicles/stand.ts';
import { Shop } from '../../src/view/vehicles/ww2/shop.ts';

const HELPERS = new Set(['shop', 'running', 'stow', 'marks', 'german', 'american']);
const count = (g: BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3, tris = (p?: PartGeo): number => [...(p?.values() ?? [])].reduce((s, g) => s + count(g), 0);
const args = process.argv.slice(2), at = args.indexOf('--top'), top = at < 0 ? 45 : Number(args.splice(at, 2)[1]);
if (!args[0]) throw new Error('usage: node tools/vehicle/tris.mts <id>[,<id>...] [--top 45]');
let log = new Map<string, number>();
const add = Shop.prototype.add as (this: Shop, ...a: unknown[]) => unknown;
Error.stackTraceLimit = 30;
Shop.prototype.add = function (this: Shop, ...a: unknown[]) {
  const from = new Error().stack!.replaceAll('\\', '/').split('\n').map((l) => /(?:at (\S+) .*)?vehicles\/ww2\/(\w+)\.ts:(\d+)/.exec(l)).find((m) => m && !HELPERS.has(m[2]!));
  const key = from ? `${from[2]}.ts:${from[3]} ${from[1] ?? ''}` : 'helpers';
  log.set(key, (log.get(key) ?? 0) + count(a.find((x) => (x as BufferGeometry)?.isBufferGeometry) as BufferGeometry));
  return add.apply(this, a);
} as never;
for (const id of args[0].split(',') as VehicleId[]) {
  log = new Map();
  const m = getModel(id), r = m.running, rows: [string, number][] = [...m.groups].map(([k, p]) => [k, tris(p)]);
  rows.push(['nodes', (m.nodes ?? []).reduce((s, n) => s + tris(n.parts), 0)]);
  if (r) {
    const def = getDef(id), links = def.kind === 'ground' && !def.wheeled && r.linkPitch ? Math.round(trackLoop(r).length / r.linkPitch) : 0;
    rows.push(['links', 2 * links * tris(r.linkGeo)], ['wheels', 2 * r.roadWheels.length * tris(r.wheelGeo)], ['sprockets', 2 * tris(r.sprocketGeo)], ['idlers', 2 * tris(r.idlerGeo)], ['rollers', 2 * (r.rollers?.length ?? 0) * tris(r.rollerGeo)], ['arms, extras', [...(r.arms ?? []), ...(r.extra ?? [])].reduce((s, e) => s + 2 * e.spots.length * tris(e.geo), 0)]);
  }
  console.log(`${id}: ${rows.reduce((s, x) => s + x[1], 0)} triangles`);
  for (const [k, n] of rows) if (n) console.log(String(n).padStart(8), k);
  if (log.size) console.log('  added by line, before parts were mirrored or merged:');
  for (const [k, n] of [...log].sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(String(n).padStart(8), k);
}
