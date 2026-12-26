import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MapId } from '../../src/core/types/ids.ts';
import type { MapProp } from '../../src/world/types.ts';
import { createMap, type GameMap } from '../helpers/maps.ts';
import { HOME } from '../../src/world/props/lived.ts';
import { isPlant } from '../../src/world/props/plants.ts';
import { foot, inRow } from '../../src/world/props/stand.ts';
import { drawn, faults } from '../helpers/places.ts';

const SEEDS = [7, 1];
const maps = new Map<string, Promise<GameMap>>();
const map = (id: MapId, seed: number) => { const k = `${id} ${seed}`; if (!maps.has(k)) maps.set(k, createMap(id, seed)); return maps.get(k)!; };

for (const id of ['valley', 'desert', 'snow', 'city', 'coast'] as const) for (const seed of SEEDS) {
  test(`${id} ${seed}: everything stands on the ground, off the roads, in its own place and climate`, async () => {
    const m = await map(id, seed), found = faults(m, await drawn(m));
    assert.deepEqual(found.map((f) => `${f.fault} ${f.p.kind}${f.with ? ` in ${f.with.kind}` : ''} ${f.much.toFixed(2)} at ${f.p.x.toFixed(0)},${f.p.z.toFixed(0)}`), []);
  });
}

const BUILT = /railtunnel|stonepier|trestle|tunnel|terrace|quayside|ship/;
test('the ground a thing is set on is the ground its model covers', async () => {
  for (const id of ['valley', 'desert', 'snow', 'city', 'coast'] as const) for (const { p, x, z, touch } of await drawn(await map(id, 7))) {
    if (inRow(p.kind) || isPlant(p.kind) || BUILT.test(p.kind)) continue;
    const [x0, x1, z0, z1] = foot(p), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
    for (let i = 0; i < x.length; i++) {
      if (!touch[i]) continue;
      const dx = x[i] - p.x, dz = z[i] - p.z, u = dx * c - dz * s, v = dx * s + dz * c, over = Math.max(u - x1, x0 - u, v - z1, z0 - v);
      assert.ok(over < 0.4, `${id}: ${p.kind} ${p.variant} touches the ground ${over.toFixed(2)} m outside the foot it is set by`);
    }
  }
});

test('no grass comes up through a deck, and what is behind a wall or over a tunnel is ground for plants', async () => {
  for (const id of ['valley', 'city', 'coast', 'snow'] as const) {
    const m = await map(id, 7);
    let bad = 0, roofs = 0;
    for (const d of m.decks) for (let u = -d.length / 2 + 0.5; u < d.length / 2; u += 1) for (let v = -d.width / 2 + 0.5; v < d.width / 2; v += 1) {
      const x = d.x + u * Math.cos(d.yaw) + v * Math.sin(d.yaw), z = d.z - u * Math.sin(d.yaw) + v * Math.cos(d.yaw), room = d.deckY - m.height(x, z, -Infinity);
      if (room > 0 && room < 1.2 && m.grass(x, z) > 0.1) bad++;
      if (d.prop.kind === 'tunnel') { roofs++; assert.equal(m.raised(x, z)?.y, d.deckY); }
    }
    assert.equal(bad, 0, `${id}: grass within reach of a deck at ${bad} spots`);
    assert.equal(roofs > 0, id === 'coast', id);
  }
});

const EDGE = /wall|hedge|fence/;
function yards(m: GameMap) {
  const left = new Set(m.props.filter((p) => p.kind === 'grave')), out: MapProp[][] = [];
  for (const first of left) {
    const list = [first];
    left.delete(first);
    for (const a of list) for (const b of left) if (Math.hypot(a.x - b.x, a.z - b.z) < 30) { left.delete(b); list.push(b); }
    out.push(list);
  }
  return out;
}
const within = (p: MapProp, x: number, z: number, room: number) => {
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = x - p.x, dz = z - p.z;
  return Math.abs(dx * c - dz * s) < p.half[0] + room && Math.abs(dx * s + dz * c) < p.half[2] + room;
};

function beaten(m: GameMap, x: number, z: number, reach: number, edge: readonly MapProp[]) {
  const n = m.splat.n, cell = m.splat.cell, half = ((n - 1) * cell) / 2, i0 = Math.round((x + half) / cell), j0 = Math.round((z + half) / cell), seen = new Set([j0 * n + i0]);
  for (const o of seen) {
    const i = o % n, j = Math.floor(o / n), u = i * cell - half, v = j * cell - half, far = Math.hypot(u - x, v - z);
    if (far > reach && m.road(u, v)) return true;
    if (far > 260) continue;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const q = (j + b) * n + i + a, qx = u + a * cell, qz = v + b * cell;
      if (seen.has(q) || [0.25, 0.5, 0.75, 1].some((t) => edge.some((p) => within(p, u + a * cell * t, v + b * cell * t, 0)))) continue;
      if (Math.hypot(qx - x, qz - z) < reach || m.road(qx, qz) || m.splat.data[q * 4 + 1] > 140) seen.add(q);
    }
  }
  return false;
}

test('graveyards lie level, walled, beside their church or town and on a path', async () => {
  for (const [id, least] of [['valley', 3], ['desert', 1], ['snow', 1], ['coast', 1], ['city', 0]] as const) for (const seed of SEEDS) {
    const m = await map(id, seed), all = yards(m);
    assert.ok(all.length >= least, `${id} ${seed}: ${all.length} graveyards`);
    for (const list of all) {
      const x = list.reduce((s, p) => s + p.x, 0) / list.length, z = list.reduce((s, p) => s + p.z, 0) / list.length, name = `${id} ${seed} graveyard at ${x.toFixed(0)},${z.toFixed(0)}`;
      const reach = Math.max(...list.map((p) => Math.hypot(p.x - x, p.z - z)));
      for (const p of list) {
        const [x0, x1, z0, z1] = foot(p), c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (u: number, v: number) => m.height(p.x + u * c + v * s, p.z - u * s + v * c), u = (x0 + x1) / 2, v = (z0 + z1) / 2;
        const steep = Math.hypot(at(u + 1.5, v) - at(u - 1.5, v), at(u, v + 1.5) - at(u, v - 1.5)) / 3;
        assert.ok(steep < 0.1, `${name}: a grave at ${p.x.toFixed(0)},${p.z.toFixed(0)} on ground of ${steep.toFixed(2)}`);
      }
      const ys = list.map((p) => m.height(p.x, p.z)), fall = Math.max(...ys) - Math.min(...ys);
      assert.ok(fall < 0.5, `${name}: ${fall.toFixed(1)} m from the lowest to the highest grave`);
      const edge = m.props.filter((p) => EDGE.test(p.kind) && Math.hypot(p.x - x, p.z - z) < reach + 40);
      let open = 0;
      for (let a = 0; a < 120; a++) {
        const dx = Math.sin((a * Math.PI) / 60), dz = Math.cos((a * Math.PI) / 60);
        let shut = false;
        for (let d = 2; d < reach + 34 && !shut; d += 0.25) shut = edge.some((p) => within(p, x + dx * d, z + dz * d, 0.3));
        if (!shut) open++;
      }
      assert.ok(open < 30, `${name}: ${((open / 120) * 100).toFixed(0)} % of its edge is open`);
      assert.ok(beaten(m, x, z, reach + 4, edge), `${name}: no path to a road`);
      const house = Math.min(...m.buildings!.map((b) => Math.hypot(b.x - x, b.z - z)));
      assert.ok(house < 40, `${name}: ${house.toFixed(0)} m from the next house`);
    }
  }
});

test('nothing of a household stands at a church, a chapel, a mosque or a tomb, nor beside a grave', async () => {
  const SACRED = /tomb|mosque|minaret|duomo|abbey|chiostro|cappella|chapel|church|nave|steeple/;
  for (const id of ['valley', 'desert', 'snow', 'city', 'coast'] as const) {
    const m = await map(id, 7), holy = m.buildings!.filter((b) => SACRED.test(b.shape.name)), graves = m.props.filter((p) => p.kind === 'grave');
    assert.ok(holy.length, id);
    for (const b of holy) assert.equal(b.shape.kind, 'church', `${id}: ${b.shape.name}`);
    for (const p of m.props) if (p.kind in HOME) {
      assert.ok(graves.every((g) => Math.hypot(g.x - p.x, g.z - p.z) >= 14), `${id}: ${p.kind} at ${p.x.toFixed(0)},${p.z.toFixed(0)} beside a grave`);
      for (const b of holy) {
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = p.x - b.x, dz = p.z - b.z;
        assert.ok(Math.abs(dx * c - dz * s) > b.shape.half[0] + 3 || Math.abs(dx * s + dz * c) > b.shape.half[2] + 3, `${id}: ${p.kind} at ${b.shape.name}`);
      }
    }
  }
});

test('the end walls under a round roof reach up to it over their whole width', async () => {
  const shapes = new Map((await Promise.all((['coast', 'desert', 'valley'] as const).map((id) => map(id, 7)))).flatMap((m) => m.buildings!.map((b) => [b.shape.name, b.shape] as const)));
  for (const name of ['cappella', 'q_hangar', 'hangar1_170x65x140']) {
    const { walls, cells, planes } = shapes.get(name)!, eave = Math.min(...planes.map((p) => p.o[1])), top = Math.max(...planes.map((p) => p.o[1] + p.rise)), span = Math.max(...planes.map((p) => Math.abs(p.o[0])));
    const roof = planes.filter((p) => p.n[0] > 0.5).map((p) => ({ y: p.o[1], w: Math.abs(p.o[0]) })).concat({ y: top, w: 0 }).sort((a, b) => a.y - b.y), under = roof.slice(1).reduce((a, q, i) => a + (q.y - roof[i].y) * (q.w + roof[i].w), 0);
    walls.forEach((w, wi) => {
      if (Math.abs(w.n[1]) < 0.5 || w.inner || Math.abs(w.length - 2 * span) > 0.5) return;
      const area = cells.reduce((a, { form: f }) => (f.t === 'panel' && f.wall === wi && f.quad[1] > eave - 0.01 ? a + ((f.quad[2] - f.quad[0] + f.quad[4] - f.quad[6]) / 2) * (f.quad[5] - f.quad[1]) : a), 0);
      assert.ok(Math.abs(area / under - 1) < 0.02, `${name}: wall ${wi} fills ${(100 * area / under).toFixed(0)} % of the round`);
    });
  }
});
