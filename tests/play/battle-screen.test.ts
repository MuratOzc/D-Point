import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { RADIO_MSGS } from '../../src/core/types/input.ts';
import type { AirDef, GroundDef } from '../../src/core/types/vehicles.ts';
import type { GameSession } from '../../src/battle/session.ts';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { PlayerAction } from '../../src/core/types/input.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { AIR_IDS, GROUND_IDS, getDef } from '../../src/content/index.ts';
import type { HudFrame } from '../../src/play/hud/frame.ts';
import { ARTY, SP } from '../../src/battle/match/consts.ts';
import { duel, field, of, run } from '../helpers/match-range.ts';
import { quietCanvas } from '../helpers/plain-canvas.ts';

Object.assign(globalThis, { addEventListener: () => {}, location: { search: '' }, matchMedia: () => ({ matches: false }), Path2D: class {}, OffscreenCanvas: class { constructor() { return quietCanvas(); } } });
const { Threats, LIFE_S, MOST } = await import('../../src/play/hud/threats.ts');
const { Feeds, PAGES, RADIO } = await import('../../src/play/hud/feeds.ts');
const { airSlots, groundSlots } = await import('../../src/play/hud/bar.ts');
const { roundSlots, storeSlots } = await import('../../src/play/hud/slots.ts');
const { BigMap } = await import('../../src/play/hud/map/bigMap.ts');
const { NOTE_S, drawMapName, drawMapUnits, strikeWordY, toMapX } = await import('../../src/play/hud/map/mapDraw.ts');
const { siteWord } = await import('../../src/play/hud/panels.ts');
const { Pen } = await import('../../src/play/hud/pen.ts');
const { Overlays } = await import('../../src/play/input/overlays.ts');
const { hintBits } = await import('../../src/play/hud/hint.ts');
const { store } = await import('../../src/play/store.ts');
const { BAR_ART, gunArt, roundArt, storeArt } = await import('../../src/play/hud/pictures.ts');

const around = (a: number, b: number, slack: number) => Math.abs(((a - b + 540) % 360) - 180) < slack;

test('a burst from one side is one mark, and a machine gun never hides the big gun', () => {
  const t = new Threats();
  for (let i = 0; i < 40; i++) t.add(7, 0, 90 + (i % 5), i * 0.05);
  assert.equal(t.list.length, 1);
  t.add(8, 2, 95, 2);
  assert.deepEqual(t.list.map((x) => x.weight), [2], 'the shell takes the place of the burst from the same side');
  for (let i = 0; i < 20; i++) t.add(7, 0, 94, 2 + i * 0.05);
  assert.deepEqual(t.list.map((x) => x.weight), [2]);
  for (let i = 0; i < 6; i++) t.add(20 + i, 0, 180 + i * 30, 3);
  assert.equal(t.list.length, MOST);
  assert.equal(t.list[0].weight, 2);
  t.add(40, 2, 270, 3.1);
  t.add(41, 1, 30, 3.1);
  assert.deepEqual(t.list.map((x) => x.weight), [2, 2, 1], 'the smallest make room');
  t.tick(3.1 + LIFE_S[0] + 0.01);
  assert.ok(t.list.every((x) => x.weight > 0));
  t.tick(3.1 + LIFE_S[2] + 0.01);
  assert.equal(t.list.length, 0);
});

test('the direction of a hit comes from the round, so an unseen shooter is marked too', () => {
  const quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 1.1), v = { id: 5, quat } as VehicleState, t = new Threats();
  const s = { localPlayerId: 'me', world: { players: new Map([['me', { vehicleId: 5 }]]), vehicles: new Map([[5, v]]) } } as unknown as GameSession;
  const west = new Vector3(1, 0, 0).applyQuaternion(quat.clone().invert());
  const hit = (o: Partial<HitReport>): SimEvent => ({ t: 'hit', report: { victimId: 5, shooterId: 99, shooterDef: 't34_85', shell: getDef('t34_85').weapons[0]!.ammo[0]!.shell.name, shellType: 'APHE', dir: west.toArray(), ...o } as HitReport });
  t.onEvent(hit({}), s, 0);
  assert.equal(t.list[0]!.weight, 2);
  assert.ok(around(t.list[0]!.bearing, 270, 0.5), `from the west, not ${t.list[0]!.bearing}`);
  t.clear();
  t.onEvent(hit({ shellType: 'MG' }), s, 0);
  assert.equal(t.list[0]!.weight, 0);
  t.onEvent(hit({ shooterDef: 'gepard', shell: getDef('gepard').weapons[0]!.ammo[0]!.shell.name, shellType: 'HEVT' }), s, 0);
  assert.equal(t.list[0]!.weight, 1);
  t.clear();
  t.onEvent(hit({ victimId: 6 }), s, 0);
  assert.equal(t.list.length, 0, 'hits on others are not mine');
});

test('each player has one mark on the map, and it goes after some seconds', () => {
  const { sim, map } = duel('ww2'), s = { world: sim.world, map, localPlayerId: 'b' } as unknown as GameSession, fd = new Feeds();
  const ping = (x: number, by: string, team: 'blue' | 'red' = 'blue') => fd.onEvent({ t: 'ping', x, z: 0, team, by }, s);
  ping(1, 'Kestrel');
  ping(2, 'Pike');
  ping(4, 'Rook', 'red');
  assert.deepEqual(fd.notes.map((n) => n.x), [1, 2], 'the enemy team is not shown');
  fd.tick(4);
  ping(5, 'Kestrel');
  assert.deepEqual(fd.notes.map((n) => n.x), [2, 5], 'the new mark takes the place of the old one');
  fd.tick(NOTE_S.ping - 3.9);
  assert.deepEqual(fd.notes.map((n) => n.x), [5]);
  fd.tick(4);
  assert.equal(fd.notes.length, 0);
});

test('the mark of an enemy stays where it was set, one for each enemy, until it fades or the enemy is gone', () => {
  const { sim, map } = duel('ww2'), foe = field(sim, 'r', 't34_85', 300, 0, 0), mate = field(sim, 'b', 'm18', -300, 0, 0), s = { world: sim.world, map, localPlayerId: 'b' } as unknown as GameSession, fd = new Feeds();
  const mark = (id: number, x: number, why: 'spotted' | 'hit' = 'spotted', team: 'blue' | 'red' = 'blue') => fd.onEvent({ t: 'mark', why, foe: id, def: 't34_85', pos: [x, 0, 0], team, by: 'b' }, s);
  mark(foe.id, 300);
  mark(99, 50, 'hit');
  mark(98, 70, 'hit', 'red');
  assert.deepEqual(fd.notes.map((n) => [n.foe!.id, n.x, n.kind, n.team]), [[foe.id, 300, 'spotted', 'red'], [99, 50, 'hit', 'red']], 'what the other side learns is not shown');
  foe.pos.x = 420;
  foe.spottedUntil = 1e9;
  fd.tick(5);
  assert.equal(fd.notes[0].x, 300);
  const drawn: number[] = [], c = new Proxy({}, { get: (_, k) => (k === 'moveTo' ? (x: number) => drawn.push(x) : k === 'fillRect' ? (x: number, _y: number, w: number) => drawn.push(x + w / 2) : k === 'drawImage' ? (_i: unknown, ...a: number[]) => drawn.push(a[4] + a[6] / 2) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
  const view = { x: 0, y: 0, size: 1000, cx: 0, cz: 0, half: 500 }, near = (x: number): boolean => drawn.some((q) => Math.abs(q - toMapX(view, x)) < 12);
  drawMapUnits(new Pen(c), s, view, null, 'blue', fd, 19);
  assert.ok(near(mate.pos.x) && near(300) && near(50) && !near(420), 'the map shows the place, never the enemy itself');
  const words = (x: number): string[] => { const out: string[] = [], t = new Proxy({}, { get: (_, k) => (k === 'fillText' ? (w: string) => out.push(w) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D, p = new Pen(t); drawMapUnits(p, s, view, null, 'blue', fd, 13); drawMapName(p, s, view, null, 'blue', fd.notes, toMapX(view, x), 500); return out; };
  assert.deepEqual(words(200), [], 'nothing is written on the map by itself');
  assert.deepEqual(words(303), ['T-34-85, 5 s ago']);
  assert.deepEqual(words(mate.pos.x), [`${mate.name}, ${getDef('m18').short}`]);
  mark(foe.id, 420, 'hit');
  assert.deepEqual(fd.notes.map((n) => [n.foe!.id, n.x]), [[99, 50], [foe.id, 420]], 'a new one takes the place of the old one');
  fd.onEvent({ t: 'kill', victimId: foe.id, victimName: 'r', victimTeam: 'red', victimDef: 't34_85', killerId: null, killerName: null, killerTeam: null, killerDef: null, weapon: '', cause: 'crew', assist: null, pos: [0, 0, 0] }, s);
  assert.deepEqual(fd.notes.map((n) => [n.kind, n.foe?.id]), [['hit', 99], ['dead', undefined]], 'a skull takes the place of the mark');
  const lost = (victimTeam: 'blue' | 'red', killerTeam: 'blue' | 'red' | null) => fd.onEvent({ t: 'kill', victimId: 50, victimName: 'x', victimTeam, victimDef: 't34_85', killerId: null, killerName: null, killerTeam, killerDef: null, weapon: '', cause: 'crew', assist: null, pos: [9, 0, 0] }, s);
  fd.tick(NOTE_S.dead + 0.1);
  assert.deepEqual(fd.notes.map((n) => n.kind), ['hit'], 'the skull goes after a short time');
  lost('red', null);
  lost('blue', 'red');
  assert.equal(fd.notes.length, 1, 'no skull for an unseen enemy we did not destroy, nor for our own');
  lost('red', 'blue');
  assert.equal(fd.notes.at(-1)!.kind, 'dead');
  fd.tick(NOTE_S.hit);
  assert.equal(fd.notes.length, 0);
});

test('the word of a strike is never behind a site or its letter', () => {
  const c = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (s: string) => ({ width: s.length * 7 }) : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D, p = new Pen(c), view = { x: 0, y: 0, size: 1000, cx: 0, cz: 0, half: 500, style: 'night' as const };
  const zones = [{ id: 'A' as const, x: 0, z: 0, radius: 50, label: 'Crossroads' }];
  for (let z = -80; z <= 80; z += 2) for (const x of [-60, 0, 40, 90]) {
    const y = strikeWordY(p, view, zones, 500 + x, 500 + z, 12, 80) - 450, beside = Math.abs(x) >= 40 + 50;
    assert.ok(beside || y < -16 || y - 10 > 100, `strike at ${x}, ${z}: word at ${y}`);
  }
});

test('a click on the plain map warns and never calls artillery; on the artillery map it calls and closes', () => {
  const { sim, map } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 900, Math.PI), acts: PlayerAction[] = [];
  run(sim, 0.2);
  const f = { session: { world: sim.world, map, localPlayerId: 'b', act: (a: PlayerAction) => { acts.push(a); sim.act('b', a); } }, me: sim.world.players.get('b')!, vehicle: v, def: getDef('tiger1') } as unknown as HudFrame, sheet = new BigMap();
  store.set({ mapMode: 'map' });
  sheet['pick'](f, 100, 50, 0);
  assert.deepEqual(acts, [{ type: 'ping', x: 100, z: 50 }]);
  assert.equal(store.get().mapMode, 'map');
  assert.equal(of(run(sim, 0.1), 'ping').length, 1);
  sheet['pick'](f, 100, 50, 2);
  assert.equal(store.get().mapMode, 'off');

  acts.length = 0;
  store.set({ mapMode: 'artillery' });
  const guard = map.spawns.red.ground[0];
  sheet['pick'](f, guard.x + ARTY.spawnGuardM - 5, guard.z, 0);
  assert.deepEqual(acts, [], 'refused before it is sent');
  sheet['pick'](f, guard.x + ARTY.spawnGuardM - 5, guard.z, 1);
  assert.equal(store.get().mapMode, 'artillery');
  sheet['pick'](f, 100, 50, 0);
  assert.deepEqual(acts, [{ type: 'artillery', x: 100, z: 50 }]);
  assert.equal(store.get().mapMode, 'off');
  assert.equal(of(run(sim, 0.1), 'artillery').length, 1);
});

test('the X-ray of my hits comes back however the map was closed', () => {
  const { sim, map } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 900, Math.PI), canvas = { style: { visibility: '' } }, sheet = new BigMap();
  const overlays = new Overlays(...([{ grip: {} }, {}, { canvas }, {}] as unknown as ConstructorParameters<typeof Overlays>));
  run(sim, 0.2);
  const f = { session: { world: sim.world, map, localPlayerId: 'b', act: () => {} }, me: sim.world.players.get('b')!, vehicle: v, def: getDef('tiger1') } as unknown as HudFrame;
  const ways = [['map', () => { overlays.setMap('off'); }], ['map', () => { sheet['pick'](f, 100, 50, 2); }], ['artillery', () => { sheet['pick'](f, 100, 50, 0); }]] as const;
  for (const [mode, close] of ways) {
    overlays.setMap(mode);
    assert.equal(canvas.style.visibility, 'hidden');
    close();
    assert.deepEqual([store.get().mapMode, canvas.style.visibility], ['off', '']);
  }
});

test('the sign of a site shows from the very edge the simulation counts, and says how it stands', () => {
  const { sim, map } = duel('ww2'), site = sim.world.zones[1], v = field(sim, 'b', 'tiger1', site.x, site.z + site.radius - 0.5, 0), f = { session: { world: sim.world, map, localPlayerId: 'b' }, me: sim.world.players.get('b')!, vehicle: v, def: getDef('tiger1') } as unknown as HudFrame;
  run(sim, 0.2);
  assert.equal(site.blueIn, 1);
  const s = Number(/yours in (\d+) s/.exec(siteWord(f)!.text)![1]);
  run(sim, s + 0.5);
  assert.equal(site.owner, 'blue');
  assert.equal(siteWord(f)!.text, 'Inside site B');
  field(sim, 'r', 't34_85', site.x, site.z, 0);
  run(sim, 0.1);
  assert.match(siteWord(f)!.text, /an enemy is here too/);
  v.pos.z = site.z + site.radius + 0.5;
  assert.equal(siteWord(f), null);
});

test('the artillery square tells the price before the call, and the call costs exactly that', () => {
  const { sim, map } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 900, Math.PI), def = getDef('tiger1') as GroundDef, me = sim.world.players.get('b')!;
  run(sim, 0.2);
  const f = { session: { world: sim.world, map, localPlayerId: 'b' }, me, vehicle: v, def, thermal: false } as unknown as HudFrame, guns = () => groundSlots(f, v, def, v.weapons.map((w) => [...w.ammo])).find((s) => s.id === 'artillery')!;
  assert.deepEqual([guns().amount, guns().lit, guns().clock], ['Free', true, undefined]);
  me.sp = SP.artillery + 10;
  sim.act('b', { type: 'artillery', x: 0, z: 0 });
  assert.equal(me.sp, SP.artillery + 10);
  run(sim, 1);
  me.sp = SP.artillery + 10;
  assert.deepEqual([guns().amount, guns().lit, guns().clock], [`${SP.artillery} SP`, true, String(ARTY.cooldownS - 1)]);
  sim.act('b', { type: 'artillery', x: 0, z: 0 });
  assert.equal(me.sp, 10);
  assert.deepEqual([guns().tone, guns().lit], ['none', false]);
});

test('every round and every store has its square and a key', () => {
  for (const id of [...GROUND_IDS.ww2, ...GROUND_IDS.modern] as VehicleId[]) { const n = roundSlots(getDef(id) as GroundDef).length; assert.ok(n >= 1 && n <= 4, `${id}: ${n}`); }
  for (const id of [...AIR_IDS.ww2, ...AIR_IDS.modern] as VehicleId[]) {
    const def = getDef(id) as AirDef, n = storeSlots(def).length;
    assert.ok(n <= 5, `${id}: ${n}`);
    assert.equal(n, def.weapons.filter((w) => w.mount === 'pylon').length, id);
  }
});

test('every round, store and gun has a picture', () => {
  const used = new Set<string>(['smoke', 'artillery', 'repair', 'extinguisher', 'tow', 'thermal', 'flares', 'flaps', 'gear', 'service']);
  for (const era of ['ww2', 'modern'] as const) for (const id of [...GROUND_IDS[era], ...AIR_IDS[era]]) {
    const def = getDef(id);
    if (def.kind === 'ground') for (const { weapon, ammo } of roundSlots(def)) used.add(roundArt(def.weapons[weapon], def.weapons[weapon].ammo[ammo].shell));
    else for (const i of storeSlots(def)) used.add(storeArt(def.weapons[i], era));
    for (const w of def.weapons) if (w.kind === 'mg' || w.kind === 'autocannon') used.add(gunArt(w));
  }
  for (const id of used) assert.ok((BAR_ART as readonly string[]).includes(id), id);
  for (const id of BAR_ART) assert.ok(existsSync(new URL(`../../public/assets/hud/${id}.webp`, import.meta.url)), id);
});

test('the tow square lights up beside a friend, says how to let go, and goes dark when alone', () => {
  const { sim, map } = duel('ww2');
  sim.addPlayer('b2', 'Pike', false, 'blue');
  const v = field(sim, 'b', 'tiger1', 0, 900, 0), def = getDef('tiger1') as GroundDef, f = { session: { world: sim.world, map }, me: sim.world.players.get('b'), vehicle: v, def } as unknown as HudFrame, tow = () => groundSlots(f, v, def, v.weapons.map((w) => [...w.ammo])).find((s) => s.id === 'tow')!;
  assert.deepEqual([tow().lit, tow().on], [false, false]);
  field(sim, 'b2', 't34_85', 0, 912, 0);
  v.vel.set(0, 0, 0);
  assert.deepEqual([tow().lit, tow().on, tow().amount], [true, false, '']);
  sim.act('b', { type: 'tow' });
  assert.deepEqual([tow().lit, tow().on, tow().amount], [true, true, 'Let go']);
  sim.act('b', { type: 'tow' });
  assert.equal(tow().on, false);
});

test('the loaded round is framed, the next one marked, the empty one dim with its reason', () => {
  const { sim, map } = duel('ww2'), v = field(sim, 'b', 'tiger1', 0, 900, 0), def = getDef('tiger1') as GroundDef, full = v.weapons.map((w) => [...w.ammo]);
  Object.assign(v.weapons[0], { loaded: 0, next: 2, reload: 2, reloadTotal: 8 });
  v.weapons[0].ammo[1] = 0;
  const s = groundSlots({ session: { world: sim.world, map }, me: sim.world.players.get('b'), vehicle: v, def } as unknown as HudFrame, v, def, full);
  assert.deepEqual(s.slice(0, 3).map((q) => [q.on, q.next, q.lit]), [[true, false, true], [false, false, false], [false, true, true]]);
  assert.equal(s[0].progress, 0.75);
  assert.match(s[1].why!, /none left$/);
});

test('an aircraft shows salvo, fuel and gear', () => {
  const { sim } = duel('ww2'), v = field(sim, 'b', 'b29', 0, 3000, 0, 1500), def = getDef('b29') as AirDef, s = airSlots(v, def, def.weapons.map(() => true));
  const bombs = s.find((q) => q.on && q.id.startsWith('store'))!;
  assert.match(bombs.tag ?? '', /×$/);
  assert.equal(s.find((q) => q.id === 'gear')!.amount, 'Up');
  assert.match(s.find((q) => q.id === 'service')!.amount, / %$/);
  const flaps = () => airSlots(v, def, def.weapons.map(() => true)).find((q) => q.id === 'flaps')!;
  v.vel.setLength(200);
  assert.deepEqual([flaps().lit, flaps().amount], [false, 'Up'], 'too fast');
  v.vel.setLength(70);
  assert.equal(flaps().lit, true);
  v.flaps = undefined;
  assert.deepEqual([flaps().lit, flaps().amount], [false, 'Gone']);
  const jet = duel('modern').sim, su = field(jet, 'b', 'su27', 0, 3000, 0, 1500), own = getDef('su27') as AirDef, auto = airSlots(su, own, own.weapons.map(() => true)).find((q) => q.id === 'flaps')!;
  assert.deepEqual([auto.lit, auto.amount], [false, 'Auto']);
});

test('the radio pages hold every message once, and each has its words', () => {
  assert.deepEqual(PAGES.flat().sort(), [...RADIO_MSGS].sort());
  for (const m of RADIO_MSGS) assert.ok(RADIO[m], m);
  assert.ok(PAGES.every((q) => q.length <= 6), 'one key each from 1 to 6');
});

test('hints print the keys of the player, even a bracket', () => {
  assert.deepEqual(hintBits('Hold []] and [F] now').filter((b) => b.key).map((b) => b.s), [']', 'F']);
});
