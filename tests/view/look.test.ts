import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { Rng } from '../../src/core/math.ts';
import type { VehicleLook } from '../../src/core/types/state.ts';
import { isJoke, getDef, roster } from '../../src/content/index.ts';
import { DECALS, FOLIAGE_CONCEALMENT, botLook, cleanLook, decalUrl, portraitUrl } from '../../src/content/looks.ts';
import { buildVehicle, parseClientMsg, vehicleWire } from '../../src/net/protocol.ts';
import '../../src/view/vehicles/made/make.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { clearings, grow } from '../../src/view/vehicles/look/bush.ts';
import { patches } from '../../src/view/vehicles/look/decal.ts';
import { BotBrain } from '../../src/battle/bots/index.ts';
import { boardOf } from '../../src/battle/bots/board.ts';
import { TICK } from '../../src/battle/match/index.ts';
import { AIRSPAWN, GROUND, duel, field, vehicleOf } from '../helpers/match-range.ts';

test('a look survives the trip from the spawn message to another client', () => {
  const look: VehicleLook = { foliage: 3, decal: 'captain_rei', paint: 'digital' };
  const msg = parseClientMsg(JSON.stringify({ t: 'spawn', req: 1, def: 'tiger1', opts: { ...GROUND, look } }));
  assert.ok(msg?.t === 'spawn');
  assert.deepEqual(msg.opts.look, look);
  const { sim } = duel('ww2');
  assert.equal(sim.spawn('b', 'tiger1', msg.opts), null);
  const v = vehicleOf(sim, 'b');
  assert.deepEqual(v.look, look);
  const wire = JSON.parse(JSON.stringify(vehicleWire(v, 0, 0, 'enemy')));
  assert.deepEqual(buildVehicle(wire, 0).look, look);
  delete wire.look;
  assert.deepEqual(buildVehicle(wire, 0).look, { foliage: 0, decal: null, paint: null });
});

test('nonsense looks are dropped and aircraft never carry bushes', () => {
  assert.deepEqual(cleanLook({ foliage: 9, decal: 'https://example.com/x.png', paint: 'gold' }, getDef('tiger1')), { foliage: 0, decal: null, paint: null });
  assert.deepEqual(cleanLook('hedge', getDef('tiger1')), { foliage: 0, decal: null, paint: null });
  const { sim } = duel('ww2');
  sim.world.players.get('b')!.sp = 999;
  assert.equal(sim.spawn('b', 'p51d', { ...AIRSPAWN, look: { foliage: 3, decal: 'sora', paint: 'digital' } }), null);
  assert.deepEqual(vehicleOf(sim, 'b').look, { foliage: 0, decal: 'sora', paint: 'digital' });
});

test('bots dress up often in 1944, less today, and seldom wear artwork', () => {
  const share = (id: 'tiger1' | 'm1a2' | 'p51d', f: (l: VehicleLook) => boolean) => { const r = new Rng(3); let n = 0; for (let i = 0; i < 4000; i++) n += f(botLook(r, getDef(id))) ? 1 : 0; return n / 4000; };
  const bushy = (l: VehicleLook) => l.foliage > 0;
  assert.ok(share('tiger1', bushy) > 0.5 && share('tiger1', bushy) < 0.66);
  assert.ok(share('m1a2', bushy) > 0.15 && share('m1a2', bushy) < 0.32);
  assert.equal(share('p51d', bushy), 0);
  assert.ok(share('tiger1', (l) => !!l.decal) < 0.1);
  assert.ok(FOLIAGE_CONCEALMENT.every((v, i, a) => !i || v < a[i - 1]));
});

test('every crew member and badge has its pictures', () => {
  assert.equal(new Set(DECALS.map((d) => d.id)).size, DECALS.length);
  for (const d of DECALS) {
    assert.ok(existsSync(`public${decalUrl(d.id)}`), d.id);
    if (d.kind === 'crew') assert.ok(existsSync(`public${portraitUrl(d.id)}`), d.id);
  }
});

test('every vehicle has room for a picture on both sides, and bushes leave it in sight', () => {
  const ray = new THREE.Raycaster();
  for (const def of [...roster('ww2'), ...roster('modern')].filter((d) => !isJoke(d))) {
    const art = patches(def, (g) => getModel(def.id).groups.get(g)?.get('paint'));
    assert.equal(art.length, 2, def.id);
    if (def.kind !== 'ground') continue;
    for (const level of [1, 2, 3] as const) {
      const growth = grow(def, level, clearings(art, level));
      for (const p of art) {
        const on = p.group === 'hull' ? growth.hull : p.group === 'turret' ? growth.turret : null;
        if (!on) continue;
        const leaves = new THREE.Mesh(on, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), { center: c, radius: r } = p.geo.boundingSphere!, out = Math.sign(c.x);
        let hidden = 0, all = 0;
        for (let i = -3; i <= 3; i++) for (let k = -3; k <= 3; k++) {
          all++;
          ray.set(new THREE.Vector3(c.x + out * 4, c.y + (i / 3) * r * 0.5, c.z + (k / 3) * r * 0.5), new THREE.Vector3(-out, 0, 0));
          ray.far = 4;
          if (ray.intersectObject(leaves).length) hidden++;
        }
        assert.ok(hidden / all < (level === 3 ? 0.45 : 0.3), `${def.id} level ${level}: ${hidden} of ${all} points behind leaves`);
      }
    }
  }
});

function secondsUnseen(foliage: VehicleLook['foliage'], range: number, speed = 0) {
  let sum = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const { sim } = duel('ww2'), bot = field(sim, 'r', 'tiger1', 0, 0, 0), mark = field(sim, 'b', 't34_85', 0, range, 0), brain = new BotBrain('r', 'regular', seed), stand = bot.pos.clone(), facing = bot.quat.clone();
    mark.look = { foliage, decal: null, paint: null };
    let t = 0;
    for (; t < 60 && !boardOf(sim).spotted.red.has(mark.id); t += TICK) {
      brain.think(sim, TICK);
      sim.step(TICK);
      sim.drainEvents();
      bot.pos.copy(stand);
      bot.quat.copy(facing);
      bot.vel.set(0, 0, 0);
      mark.pos.set(0, 0, range);
      mark.vel.set(speed, 0, 0);
    }
    sum += t;
  }
  return sum / 6;
}
test('a still bush is spotted later, a moving one is not', (t) => {
  const bare = secondsUnseen(0, 900), hedge = secondsUnseen(3, 900), far = secondsUnseen(3, 1500), farBare = secondsUnseen(0, 1500);
  const moving = secondsUnseen(3, 900, 8), movingBare = secondsUnseen(0, 900, 8);
  t.diagnostic(`900 m: bare ${bare.toFixed(1)} s, hedge ${hedge.toFixed(1)} s; 1500 m: bare ${farBare.toFixed(1)} s, hedge ${far.toFixed(1)} s; moving at 900 m: ${movingBare.toFixed(1)} and ${moving.toFixed(1)} s`);
  assert.ok(hedge > bare * 1.4);
  assert.ok(farBare < 60);
  assert.equal(Math.round(far), 60);
  assert.equal(moving, movingBare);
});
