import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDef, isSled, roster } from '../../src/content/index.ts';
import { racksOf } from '../../src/battle/ammo.ts';
import { anchorsOf } from '../../src/view/scenes/anchors.ts';
import { inOrder, landOf } from '../../src/menu/deploy/order.ts';
import { assign, onEdge, type Box, type Spot } from '../../src/menu/deploy/corners.ts';

const ALL = (['ww2', 'modern'] as const).flatMap((e) => roster(e));
const box = (x: number, y: number): Box => ({ x, y, w: 220, h: 70 });
const CORNERS = [box(20, 20), box(760, 20), box(20, 560), box(760, 560)];
const side = (a: Spot, b: Spot, c: Spot) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
const crossing = (a: Spot, b: Spot, c: Spot, d: Spot) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

test('every vehicle has its three points on or beside itself, on the side that is looked at', () => {
  for (const d of ALL) for (const s of [1, -1] as const) for (const stores of ['guns', 'full'] as const) {
    const a = anchorsOf(d, s, stores), name = `${d.id} ${s} ${stores}`;
    for (const [id, p] of Object.entries(a)) assert.ok(p.at.every(Number.isFinite) && Math.abs(p.at[0]) <= d.dims[0] / 2 + 0.8 && Math.abs(p.at[2]) <= d.dims[2] / 2 + 3, `${name} ${id} ${p.at}`);
    assert.ok(a.look.at[0] * s > 0, `${name}: the paint is on the other side`);
  }
});
test('the list stands by country, light before heavy, sleds and aircraft last', () => {
  const list = inOrder(roster('ww2'), true), ground = list.filter((d) => d.kind === 'ground'), land = ground.map(landOf);
  assert.deepEqual(land, [...land].sort());
  assert.ok(list.slice(ground.length).every((d) => d.kind === 'air'));
  assert.ok(isSled(ground.at(-1)!) && isSled(ground.at(-2)!));
  const at = (short: string) => ground.findIndex((d) => d.short === short);
  assert.ok(at('Puma') >= 0 && at('Puma') < at('Panther G') && at('Panther G') < at('Tiger I'));
});
test('the ammunition point is a real rack wherever there is one', () => {
  const tiger = getDef('tiger1');
  assert.deepEqual(anchorsOf(tiger, 1, 'full').load.at, racksOf(tiger)[0].def.center);
});
test('each point gets a corner of its own and no two lines cross', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 400; n++) {
    const at = Array.from({ length: 3 }, () => ({ x: 280 + rnd() * 440, y: 150 + rnd() * 350 })), { places } = assign(at, CORNERS, [0, 1, 2, 3]), from = at.map((p, i) => onEdge(CORNERS[places[i]], p));
    assert.equal(new Set(places).size, 3);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(!crossing(at[i], from[i], at[j], from[j]), `${JSON.stringify(at)} ${places}`);
  }
});
test('the corner of the report stays free', () => {
  assert.ok(!assign([{ x: 300, y: 160 }, { x: 500, y: 300 }, { x: 600, y: 480 }], CORNERS, [1, 2, 3]).places.includes(0));
});
