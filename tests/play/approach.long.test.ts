import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEG, clamp } from '../../src/core/math.ts';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import type { BattleMap } from '../../src/world/types.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, getAir } from '../../src/content/index.ts';
import { Approach, needOf, type Guidance } from '../../src/play/hud/approach.ts';
import { stepAir } from '../../src/battle/air/index.ts';
import { indicated, pressFlaps } from '../../src/battle/air/flaps.ts';
import { onOwnField } from '../../src/battle/air/fuel.ts';
import { airSpec } from '../../src/battle/air/spec.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { createMap } from '../helpers/maps.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';

const DEFS = [...AIR_IDS.ww2, ...AIR_IDS.modern].map(getAir).filter((d) => !d.rotor);
const FIELD = { x: 0, z: -5200, yaw: 0, length: 1700 };
function field(): BattleMap {
  const map = testMap({ surface: 'road', height: () => 15 });
  return { ...map, spawns: { blue: { ...map.spawns.blue, airfield: FIELD }, red: map.spawns.red } };
}
const armed = (d: AirDef) => d.weapons.map((w) => ({ ammo: w.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: 0, magazine: 0, heat: 0 }) as unknown as VehicleState['weapons'][number]);
function plane(d: AirDef, o: { x: number; y: number; z: number; yaw: number; speed: number }) {
  const v = makeVehicle(d, o);
  v.weapons = armed(d);
  v.grounded = false;
  v.throttle = 0.5;
  v.fuel = 0.15;
  return v;
}

function obey(d: AirDef, v: VehicleState, map: BattleMap, seconds: number): { stopped: number; sink: number; lines: string[]; last: Guidance | null } {
  const a = new Approach(), i = neutralInput(), home = map.spawns[v.team].airfield, hz = 60, lines: string[] = [];
  let heading = Math.atan2(v.vel.x, v.vel.z), pitch = 0, seen = '', pressed = -999, wait = 0, sink = 0, last: Guidance | null = null, climb = 0;
  i.throttle = 0.5;
  for (let k = 0; k < seconds * hz; k++) {
    const g = last = a.next(v, d, map);
    if (k % 24 === 0) {
      const say = seen;
      seen = g?.cue.text ?? '';
      if (say && lines.at(-1)?.replace(/^\d+ /, '') !== say) lines.push(`${Math.round(k / hz)} ${say}`);
      wait = Math.max(0, wait - 0.4);
      climb = Math.max(0, climb - 0.4);
      const run = g ? Math.atan2(g.dirX, g.dirZ) : heading, final = g?.leg === 'final' || g?.leg === 'flare', sp = v.vel.length(), keep = clamp(i.throttle + (airSpec(d).stallMs * 1.45 - sp) * 0.006, 0.1, 1);
      if (climb > 0) { i.throttle = 1.1; pitch = 7; }
      else if (/Turn right/.test(say)) heading = Math.atan2(v.vel.x, v.vel.z) - 25 * DEG;
      else if (/Turn left/.test(say)) heading = Math.atan2(v.vel.x, v.vel.z) + 25 * DEG;
      else if (/go around|Go around/.test(say)) climb = 12;
      else if (final) {
        const bend = clamp(Math.abs(g.across) / 12, 2, 25) * DEG;
        heading = run + (/Steer left/.test(say) ? bend : /Steer right/.test(say) ? -bend : 0);
        pitch = -clamp(Math.atan2(v.pos.y - g.y, Math.max(g.ahead, 150)) / DEG, 0, 8);
        i.throttle = keep;
        if (/Too slow/.test(say)) { i.throttle = 1; pitch = Math.max(pitch, -2); }
        if (/Too high/.test(say)) { i.throttle = Math.min(i.throttle, 0.15); pitch -= 2; }
        if (/Too low/.test(say)) { i.throttle = Math.max(i.throttle, 0.7); pitch = 2; }
        if (/A little low/.test(say)) { i.throttle = Math.max(i.throttle, 0.5); pitch += 2; }
        if (/raise the nose gently/.test(say)) { i.throttle = 0; pitch = -1.6; }
        if (/Sinking too fast|Raise the nose a little/.test(say)) pitch = 1;
        if (/settle/.test(say)) { i.throttle = 0; pitch = -0.8; }
      } else { pitch = clamp((400 - (v.pos.y - 15)) * 0.02, -3, 3); i.throttle = /Too slow/.test(say) ? 1.1 : keep; }
      i.brake = /Hold \[S\]/.test(say);
      if (i.brake) i.throttle = 0;
      if (/\[L\]/.test(say) && v.gearDown === /raises/.test(say) && !v.grounded && wait === 0) { v.gearDown = !v.gearDown; wait = 2; }
      if (/\[F\]/.test(say) && !v.grounded && k - pressed > hz) { assert.equal(pressFlaps(v, d, indicated(v)), null, `${d.id}: ${say}`); pressed = k; }
      if (v.grounded) {
        const back = /Roll back/.test(say);
        i.throttle = back && v.vel.length() < 7 ? 0.35 : 0;
        i.brake = !back;
        pitch = 0;
        if (back) heading = Math.atan2(home.x - v.pos.x, home.z - v.pos.z);
      }
    }
    i.aim.set(Math.sin(heading) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), Math.cos(heading) * Math.cos(pitch * DEG));
    const r = stepAir(v, d, i, FIT, map, 1 / hz);
    sink = Math.max(sink, r.touchdown);
    assert.ok(!r.crashed && !r.breakup, `${d.id} ${r.crashed ? 'crashes' : 'breaks up'} after ${(k / hz).toFixed(0)} s at ${v.pos.toArray().map(Math.round)}: ${lines.slice(-6).join(' | ')}`);
    if (onOwnField(v, map)) return { stopped: k / hz, sink, lines, last };
  }
  return { stopped: Infinity, sink, lines, last };
}

test('a pilot who only follows the guide lands every aircraft and stops on the airfield', () => {
  const starts = [
    { name: 'straight in', x: 0, y: 520, z: 1500, yaw: Math.PI },
    { name: 'from the left and crooked', x: 1800, y: 700, z: 1800, yaw: Math.PI + 0.5 },
    { name: 'from the right, low', x: -1500, y: 260, z: 1000, yaw: Math.PI - 0.1 },
    { name: 'from behind the field', x: 600, y: 500, z: -12000, yaw: 0 },
  ];
  let first = 0;
  for (const d of DEFS) for (const s of starts) {
    const v = plane(d, { ...s, speed: d.cornerMs }), r = obey(d, v, field(), 400);
    if (process.env.SHOW) console.log(d.id, s.name, r.stopped.toFixed(0), `sink ${r.sink.toFixed(1)}`, r.lines.join(' | '));
    assert.ok(r.stopped < 400, `${d.id} ${s.name}: never stops on the field, last at ${v.pos.toArray().map(Math.round)}: ${r.lines.slice(-8).join(' | ')}`);
    assert.ok(r.sink < airSpec(d).sink, `${d.id} ${s.name}: ${r.sink.toFixed(1)} m/s`);
    if (!r.lines.some((l) => /[Gg]o around/.test(l))) first++;
  }
  assert.ok(first >= 26, `only ${first} of ${DEFS.length * starts.length} land at the first attempt`);
});

for (const [id, craft] of [['valley', 'il2m'], ['desert', 'a10c'], ['snow', 'p51d'], ['city', 'f16c'], ['coast', 'bf109k']] as const) test(`${id}: the guide brings an aircraft home over the real ground, also after a missed landing`, async () => {
  const map = await createMap(id, 45), d = getAir(craft);
  for (const team of ['blue', 'red'] as const) {
    const f = map.spawns[team].airfield, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    for (const s of [{ name: 'from the battle', from: 4600, yaw: f.yaw + Math.PI }, { name: 'after a missed landing', from: 0, yaw: f.yaw + Math.PI }]) {
      const v = plane(d, { x: f.x + fx * s.from + 60, y: map.height(f.x, f.z) + (s.from ? 450 : 60), z: f.z + fz * s.from, yaw: s.yaw, speed: d.cornerMs });
      v.team = team;
      const r = obey(d, v, map, 500);
      if (process.env.SHOW) console.log(id, team, s.name, r.stopped.toFixed(0), `sink ${r.sink.toFixed(1)}`, r.lines.join(' | '));
      assert.ok(r.stopped < 500, `${team} ${s.name}: never stops on the field, last at ${v.pos.toArray().map(Math.round)}: ${r.lines.slice(-8).join(' | ')}`);
      assert.ok(r.sink < airSpec(d).sink, `${team} ${s.name}: ${r.sink.toFixed(1)} m/s`);
    }
  }
});

test('the way home shows only when there is a reason', () => {
  const d = getAir('p51d'), map = field(), at = (o: Partial<{ x: number; y: number; z: number; yaw: number; speed: number }>) => { const v = plane(d, { x: 0, y: 900, z: 0, yaw: 0, speed: d.cornerMs, ...o }); v.fuel = 1; return v; };
  const show = (v: VehicleState): Guidance | null => new Approach().next(v, d, map);
  assert.equal(show(at({})), null, 'full and healthy over the battle');
  assert.equal(show(at({ z: -3500, y: 300 })), null, 'flying away from the field at speed');
  const dry = at({});
  dry.fuel = 0.1;
  assert.equal(show(dry)!.need, 'fuel');
  const holed = at({}), wing = d.modules.findIndex((m) => m.type === 'wing_l');
  holed.modules[wing].hp = holed.modules[wing].max * 0.3;
  assert.equal(show(holed)!.need, 'damage');
  const slow = at({ z: -1500, y: 300, yaw: Math.PI, speed: 80 });
  slow.vel.y = -2;
  assert.equal(show(slow)!.leg, 'final', 'slow, low and towards the runway means landing');
  const start = at({ z: -5700, y: 15 + d.gearHeight, speed: 0 });
  start.grounded = start.gearDown = true;
  assert.equal(show(start), null, 'waiting for take-off after a spawn');
});

test('empty guns or racks send an aircraft home', () => {
  for (const d of DEFS) {
    const v = plane(d, { x: 0, y: 900, z: 0, yaw: 0, speed: d.cornerMs });
    v.fuel = 1;
    assert.equal(needOf(v, d), null, `${d.id} with everything on board`);
    d.weapons.forEach((w, i) => { if (w.mount === 'pylon') v.weapons[i].ammo.fill(0); });
    if (d.weapons.some((w) => w.mount === 'pylon' && w.ammo.some((a) => a.count))) assert.equal(needOf(v, d), 'stores', d.id);
    v.weapons.forEach((w) => w.ammo.fill(0));
    assert.equal(needOf(v, d), d.weapons.some((w) => w.mount === 'fixed' && w.ammo[0].count) ? 'ammo' : 'stores', `${d.id} with nothing left`);
  }
});

test('service is shown until ready, and take-off ends it', () => {
  const d = getAir('il2m'), map = field(), v = plane(d, { x: 0, y: 700, z: -2000, yaw: Math.PI, speed: 100 }), a = new Approach();
  a.next(v, d, map);
  v.pos.set(0, 15 + d.gearHeight, -5200);
  v.vel.set(0, 0, 0);
  v.grounded = v.gearDown = true;
  v.service = { repair: 0.4, rearm: 0.7, fuel: 0.9, left: 14 };
  assert.equal(a.next(v, d, map)!.leg, 'serve');
  v.service = { repair: 1, rearm: 1, fuel: 1, left: 0 };
  v.fuel = 1;
  assert.equal(a.next(v, d, map)!.leg, 'ready');
  v.service = null;
  v.vel.set(0, 0, 20);
  assert.equal(a.next(v, d, map), null);
  v.grounded = false;
  v.pos.y += 20;
  assert.equal(a.next(v, d, map), null, 'climbing out with the gear still down is not a landing');
});
