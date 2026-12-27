import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { isSled, roster } from '../../src/content/index.ts';
import type { GameSession } from '../../src/battle/session.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import { createMap } from '../helpers/maps.ts';
import { byPrice, inOrder, landOf } from '../../src/menu/deploy/order.ts';
import { foesNear } from '../../src/menu/deploy/near.ts';
import { Drop } from '../../src/play/camera/drop.ts';
import { Overlook } from '../../src/view/scenes/overlook.ts';

test('the garage stands by country, light before heavy, sleds and aircraft last', () => {
  const list = inOrder(roster('ww2'), true), ground = list.filter((d) => d.kind === 'ground'), land = ground.map(landOf);
  assert.deepEqual(land, [...land].sort());
  assert.ok(list.slice(ground.length).every((d) => d.kind === 'air'));
  assert.ok(isSled(ground.at(-1)!) && isSled(ground.at(-2)!));
  const at = (short: string) => ground.findIndex((d) => d.short === short);
  assert.ok(at('Puma') >= 0 && at('Puma') < at('Panther G') && at('Panther G') < at('Tiger I'));
});
test('the vehicles of a battle go from the cheapest to the dearest', () => {
  for (const era of ['ww2', 'modern'] as const) { const cost = byPrice(roster(era)).map((d) => d.cost); assert.deepEqual(cost, [...cost].sort((a, b) => a - b)); }
});
test('from above every start and every site is in the picture, on every map, for both teams, on wide and narrow screens', async () => {
  for (const id of ['valley', 'desert', 'snow', 'city', 'coast'] as MapId[]) {
    const map = await createMap(id);
    for (const team of ['blue', 'red'] as const) for (const aspect of [16 / 9, 844 / 390, 4 / 3]) {
      const cam = new PerspectiveCamera(60, aspect, 5, 30000), view = new Overlook();
      let told = 0;
      view.onPose = () => { told++; };
      assert.equal(view.pose(cam), false, 'not before it begins');
      view.begin(map, team);
      view.onPose = () => { told++; };
      assert.ok(view.pose(cam));
      assert.equal(told, 1);
      for (const s of [...map.spawns[team].ground, ...map.zones]) {
        const p = new Vector3(s.x, map.height(s.x, s.z), s.z).project(cam);
        assert.ok(Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.95 && p.z < 1, `${id} ${team} ${aspect.toFixed(2)}: ${p.toArray().map((n) => n.toFixed(2))}`);
      }
    }
  }
});
test('only a start with a seen enemy close by warns', async () => {
  const map = await createMap('valley'), [a] = map.spawns.blue.ground, s = { map, localPlayerId: 'b', world: { players: new Map([['b', { team: 'blue' }]]) } } as unknown as GameSession;
  const [, , c] = map.spawns.blue.ground, near = foesNear(s, [{ x: a.x, z: a.z, foe: {} }]);
  assert.ok(near.includes(0) && !near.includes(2), `${near}, ${Math.hypot(a.x - c.x, a.z - c.z)} m apart`);
  assert.deepEqual(foesNear(s, [{ x: a.x + 100, z: a.z }, { x: a.x, z: a.z + 5000, foe: {} }]), []);
});
test('the camera falls from above to the vehicle without a jump, never into the ground, and a press hurries it', () => {
  const height = () => 0, body = new Vector3(0, 1, 0), home = () => { const c = new PerspectiveCamera(60, 16 / 9); c.position.set(0, 5, -12); c.lookAt(0, 3, 40); return c; };
  const fall = (hurry: boolean) => {
    const drop = new Drop(), from = new PerspectiveCamera(38);
    from.position.set(0, 900, -1600);
    from.lookAt(0, 0, 0);
    drop.begin(from, 38);
    if (hurry) drop.hurry();
    let n = 0, far = Infinity, fov = 38;
    const last = from.quaternion.clone();
    for (; drop.on && n < 600; n++) {
      const cam = home(), was = far;
      fov = drop.apply(cam, body, 60, 1 / 60, height);
      far = cam.position.distanceTo(home().position);
      assert.ok(far <= was + 1e-6, 'always nearer');
      assert.ok(cam.position.y > 1);
      if (!hurry) assert.ok(cam.quaternion.angleTo(last) < 0.06, `turns ${cam.quaternion.angleTo(last)} in one frame`);
      last.copy(cam.quaternion);
    }
    assert.equal(fov, 60);
    return n;
  };
  const slow = fall(false);
  assert.ok(slow > 90 && slow < 150, `${slow} frames`);
  assert.ok(fall(true) < slow / 3);
});
