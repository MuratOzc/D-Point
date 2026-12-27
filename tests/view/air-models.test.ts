import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { AirId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, getAir } from '../../src/content/index.ts';
import '../../src/view/vehicles/made/make.ts';
import type { AirModel } from '../../src/view/vehicles/air/build.ts';
import { HANDS, readings } from '../../src/view/vehicles/air/cabin.ts';
import { DE, type Dial, NATO, RU, SU, turnOf, US } from '../../src/view/vehicles/air/dials.ts';
import { FACE_GRID } from '../../src/view/vehicles/air/faces.ts';
import { SCREEN_GRID } from '../../src/view/vehicles/air/pages.ts';
import { SHEETS } from '../../src/view/vehicles/air/sheets.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import type { PartGeo } from '../../src/view/vehicles/kit.ts';

const STEP = 1 / 30, SURFACES = 10, ALL = [...AIR_IDS.ww2, ...AIR_IDS.modern];
const tris = (p: PartGeo | undefined) => [...(p?.values() ?? [])].reduce((s, g) => s + g.index!.count / 3, 0);
const modelOf = (id: AirId) => getModel(id) as AirModel;
const stateOf = (def: AirDef) => ({
  id: 1, defId: def.id, alive: true, pos: new THREE.Vector3(0, 1000, 0), quat: new THREE.Quaternion(), vel: new THREE.Vector3(0, 0, 150), stick: new THREE.Vector3(), throttle: 0.8, afterburner: false, gearDown: false, rpm: 0.9, fuel: 0.6, gLoad: 1, aoa: 0, flares: 0,
  modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })), crew: def.crew.map(() => ({ hp: 1, max: 1 })), weapons: def.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), reload: 0, heat: 0, shell: 0 })),
}) as unknown as VehicleState;

function flying(id: AirId) {
  const def = getAir(id), model = modelOf(id), s = stateOf(def), nodes = model.nodes!.map((n) => { const obj = new THREE.Group(); obj.position.set(...n.pivot); return { def: n, obj }; }), move = model.animate!({ def, nodes, cockpit: new THREE.Group() });
  const shown = () => nodes.filter((n) => n.obj.visible && (n.def.name !== 'burner' || s.afterburner)).map((n) => n.def);
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += STEP) move(s, STEP, false); };
  move(s, 0, false);
  return { def, model, s, nodes, shown, run, hull: tris(model.groups.get('hull')) };
}

for (const id of ALL) test(`${id}: shape, skin sheet and panel stay within their limits`, (t) => {
  const { model, shown, hull, s, run } = flying(id), out = hull + shown().reduce((n, d) => n + tris(d.parts), 0), own = tris(model.cockpit);
  const inside = out - model.nodes!.filter((n) => n.name === 'flush').reduce((n, d) => n + (shown().includes(d) ? tris(d.parts) : 0), 0) + own;
  s.gearDown = true;
  run(6);
  const down = hull + shown().reduce((n, d) => n + tris(d.parts), 0);
  t.diagnostic(`${out} triangles flying, ${down} with the gear down, cockpit ${own}, first person at least ${inside}`);
  assert.ok(out <= 60000, `${out} flying`);
  assert.ok(down <= 66000, `${down} with the gear down`);
  assert.ok(inside <= 60000, `${inside} in first person`);
  assert.deepEqual(model.surfaces.map((x) => x.name), [...SHEETS[id].surfaces]);
  assert.equal(SHEETS[id].charts.length, SHEETS[id].surfaces.length * 9);
  assert.ok(model.surfaces.length <= SURFACES);
  assert.ok(model.panel.faces.length <= FACE_GRID ** 2, `${model.panel.faces.length} faces`);
  assert.ok(model.panel.pages.length <= SCREEN_GRID ** 2, `${model.panel.pages.length} pages`);
  assert.ok(model.panel.hands.length <= HANDS, `${model.panel.hands.length} hands`);
  for (const parts of [model.groups.get('hull')!, ...model.nodes!.map((n) => n.parts)]) for (const g of parts.values()) {
    const p = g.getAttribute('position'), surf = g.getAttribute('surf');
    for (let i = 0; i < p.count; i++) if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) assert.fail(`vertex ${i} is not a number`);
    for (let i = 0; surf && i < surf.count; i++) if (surf.getX(i) < 0 || surf.getX(i) > model.surfaces.length) assert.fail(`surface ${surf.getX(i)}`);
  }
});

test('gear legs travel both ways, stand on the wheels and stay hidden behind a closed skin', () => {
  const foot = new THREE.Vector3();
  for (const id of ALL.filter((i) => !getAir(i).rotor)) {
    const { def, s, nodes, run, shown } = flying(id), legs = nodes.filter((n) => n.def.name === 'gear' && Math.abs(n.def.axis[0]) + Math.abs(n.def.axis[1]) + Math.abs(n.def.axis[2]) > 0.5), up = new Set(shown());
    const lowest = () => {
      let y = Infinity;
      for (const { def: n, obj } of legs) if (obj.visible) for (const g of n.parts.values()) { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) y = Math.min(y, foot.fromBufferAttribute(p, i).applyQuaternion(obj.quaternion).y + obj.position.y); }
      return y;
    };
    assert.ok(legs.length >= 2, `${id} has ${legs.length} legs`);
    const away = lowest();
    s.gearDown = true;
    run(2.25);
    const half = lowest();
    run(3);
    const down = lowest();
    assert.ok(Math.abs(down + def.gearHeight) < 0.06, `${id} stands ${down.toFixed(2)} instead of ${-def.gearHeight}`);
    assert.ok(half > down + 0.05 && (away === Infinity || away > down + 0.3), `${id}: up ${away}, half ${half}, down ${down}`);
    s.gearDown = false;
    run(5.5);
    assert.deepEqual(new Set(shown()), up, `${id} does not close up again`);
  }
});

test('rotors keep their size at every speed, load and stick', () => {
  const at = new THREE.Vector3();
  for (const id of ALL.filter((i) => getAir(i).rotor)) {
    const { s, nodes, run } = flying(id), seen = new Set<string>();
    for (const rpm of [0.1, 0.4, 0.75, 1, 1.1]) for (const stick of [-1, 0, 1]) for (const gLoad of [0, 1, 1.6]) {
      Object.assign(s, { rpm, gLoad });
      s.stick.set(stick, 0, stick);
      for (let k = 0; k < 6; k++) {
        run(STEP);
        for (const { def: n, obj } of nodes) if (n.name === 'own' && obj.visible) for (const [mat, g] of n.parts as ReadonlyMap<string, THREE.BufferGeometry>) {
          const p = g.getAttribute('position');
          if (mat !== 'blur' && mat !== 'decal') continue;
          seen.add(`${n.pivot.join()} ${mat}`);
          for (let i = 0; i < p.count; i += 7) {
            const far = at.fromBufferAttribute(p, i).length(), now = at.multiply(obj.scale).applyQuaternion(obj.quaternion).length();
            if (Math.abs(now - far) > far * 0.01 + 0.001) assert.fail(`${id} ${mat} at rpm ${rpm}, stick ${stick}: ${now.toFixed(2)} m from the hub instead of ${far.toFixed(2)}`);
          }
        }
      }
    }
    assert.equal([...seen].filter((x) => x.endsWith('blur')).length, 2, `${id}: ${[...seen].join(' | ')}`);
  }
});

test('bomb bays open for a drop and shut again', () => {
  for (const id of ['b29', 'he177', 'b2', 'tu160'] as const) {
    const { def, s, shown, run } = flying(id), shut = new Set(shown()), i = def.weapons.findIndex((w) => w.kind === 'bombs');
    run(0.5);
    assert.deepEqual(new Set(shown()), shut);
    s.weapons[i].ammo[0]--;
    run(0.5);
    const open = shown();
    assert.ok(open.some((n) => !shut.has(n)) && [...shut].some((n) => !open.includes(n)), `${id} stays shut`);
    run(7);
    assert.deepEqual(new Set(shown()), shut, `${id} stays open`);
  }
});

test('stores leave the wings one by one and none is left on an empty aircraft', () => {
  for (const id of ALL.filter((i) => !getAir(i).alwaysLoaded)) {
    const { def, s, shown, run, hull } = flying(id), weight = () => hull + shown().reduce((n, d) => n + tris(d.parts), 0);
    let last = weight(), hung = 0;
    def.weapons.forEach((w, i) => {
      if (w.ammo[0].count !== w.muzzles.length || w.kind === 'nuke') return;
      hung++;
      for (let left = w.ammo[0].count - 1; left >= 0; left--) {
        s.weapons[i].ammo[0] = left;
        run(STEP);
        assert.ok(weight() < last, `${id}: ${w.name} number ${left + 1} still hangs there`);
        last = weight();
      }
    });
    assert.ok(hung > 0, `${id} carries nothing`);
  }
});

test('instruments show the true values', () => {
  const def = getAir('p51d'), s = stateOf(def), r = readings(def), at = (d: Dial, hand = 0) => { const h = d.hands[hand], v = h.of(r); return h.scale ? turnOf(h.scale, v) : ((v % 360) + 360) % 360; };
  const mark = (d: Dial, v: number) => turnOf(d.face.scale!, v);
  s.vel.set(0, 0, 400 / 3.6);
  s.pos.y = 3500 / 3.28084;
  s.quat.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  r.read(s, 0, 0);
  const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 0.6, `${what}: ${a.toFixed(1)} instead of ${b.toFixed(1)} degrees`);
  near(at(US.speed(def.vne)), mark(US.speed(def.vne), 400 / 1.609344), 'P-51 speed in mph');
  near(at(DE.speed(def.vne)), mark(DE.speed(def.vne), 400), 'Bf 109 speed in km/h');
  near(at(RU.speed(def.vne)), mark(RU.speed(def.vne), 400), 'Il-2 speed in km/h');
  near(at(SU.speed(1600, 420)), mark(SU.speed(1600, 420), 400), 'Su-27 speed in km/h');
  near(at(NATO.speed(800, 411)), mark(NATO.speed(800, 411), 400 / 1.852), 'F-16 speed in knots');
  near(at(US.alt, 2), 180, 'long hand at 3500 ft');
  near(at(US.alt, 1), 126, 'short hand at 3500 ft');
  assert.ok(Math.abs(r.heading - 90) < 0.1, `nose to the east reads ${r.heading}`);
  s.vel.set(0, 10, 100);
  r.read(s, 0, 0);
  near(at(US.climb), mark(US.climb, 10 * 196.85), 'climb in ft/min');
});

test('no scale runs backwards and no needle leaves its dial', () => {
  for (const id of ALL) {
    const def = getAir(id), { panel } = modelOf(id), s = stateOf(def), r = readings(def);
    for (const { title, scale } of panel.faces) for (let i = 1; scale && i < scale.length; i++) assert.ok(scale[i][0] > scale[i - 1][0] && (scale[i][1] - scale[i - 1][1]) * (scale[1][1] - scale[0][1]) > 0, `${id}: ${title}`);
    for (const [speed, alt, throttle, fuel] of [[0, 0, 0, 0], [def.vne, 12000, 1.1, 1], [90, 300, 0.5, 0.4]] as const) {
      s.vel.set(0, speed * 0.2, speed);
      s.pos.y = alt;
      Object.assign(s, { throttle, fuel, rpm: throttle });
      r.read(s, STEP, 1);
      panel.hands.forEach((h, i) => { const v = h.of(r), a = h.scale ? turnOf(h.scale, v) : v; assert.ok(Number.isFinite(a), `${id}: hand ${i} reads ${v}`); });
    }
  }
});
