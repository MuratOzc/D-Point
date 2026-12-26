import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import type { GameSession } from '../../src/battle/session.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import type { AirDef } from '../../src/core/types/vehicles.ts';
import { getDef } from '../../src/content/index.ts';
import type { HudFrame, ViewMode } from '../../src/play/hud/frame.ts';
import type { Guidance } from '../../src/play/hud/approach.ts';
import { duel, field, run } from '../helpers/match-range.ts';
import { plainCanvas, quietCanvas } from '../helpers/plain-canvas.ts';

const W = 1600, H = 900;
Object.assign(globalThis, {
  addEventListener: () => {}, location: { search: '' }, matchMedia: () => ({ matches: false }), Path2D: class {}, devicePixelRatio: 1, innerWidth: W, innerHeight: H,
  OffscreenCanvas: class { constructor() { return quietCanvas(); } }, document: { fonts: { load: async () => [] }, createElement: quietCanvas, pointerLockElement: {} },
  fetch: async () => ({ ok: true, blob: async () => null }), createImageBitmap: async () => ({ width: 256, height: 256 }),
});
const { HudOverlay } = await import('../../src/play/hud/index.ts');
const { drawFrames, drawLanding } = await import('../../src/play/hud/landing.ts');
const { store } = await import('../../src/play/store.ts');

function drawn(id: VehicleId, views: readonly ViewMode[], more: (hud: InstanceType<typeof HudOverlay>, f: HudFrame) => void = () => {}): string[] {
  const def = getDef(id), air = def.kind === 'air', { sim, map } = duel(def.era), found = new Set<string>(), hud = new HudOverlay(plainCanvas(W, H, found));
  sim.addPlayer('b2', 'Pike', false, 'blue');
  sim.addPlayer('b3', 'Wren', false, 'blue');
  const v = field(sim, 'b', id, 0, 900, Math.PI, air ? 1200 : 0), foe = field(sim, 'r', def.era === 'ww2' ? 't34_85' : 't90m', 0, 500, 0), mate = field(sim, 'b2', def.era === 'ww2' ? 'panther_g' : 'm1a2', 20, 860, 0), near = field(sim, 'b3', def.era === 'ww2' ? 'tiger1' : 'm2a3', 22, 861, 0);
  run(sim, 0.1);
  const s = { world: sim.world, map, localPlayerId: 'b', mode: 'solo', act: () => {} } as unknown as GameSession, me = sim.world.players.get('b')!, camera = new PerspectiveCamera(60, W / H, 0.1, 9000), tell = (e: object) => { hud.onEvent({ ...e } as SimEvent, s); };
  Object.assign(sim.world.weather, { snow: 1, cover: 1, sunElevDeg: 40, wind: [6, 4] });
  v.weapons.forEach((w) => { w.reload = 2; w.reloadTotal = 8; });
  v.crew[0].hp = 0;
  v.modules[0].hp = v.modules[0].max * 0.4;
  v.repair = { ...v.repair, kind: 'repair', left: 3, total: 9 };
  v.rangeM = 400;
  v.lock = { ...v.lock, targetId: foe.id, progress: 0.5 } as typeof v.lock;
  Object.assign(sim.world.zones[1], { control: 0.4, owner: 'red' });
  camera.position.copy(v.pos).add(new Vector3(0, 6, 12));
  camera.lookAt(air ? new Vector3(0, 0, 500) : foe.pos);
  camera.updateMatrixWorld();
  tell({ t: 'mark', why: 'hit', foe: foe.id, def: foe.defId, pos: [0, 0, 500], team: 'blue', by: 'b' });
  tell({ t: 'mark', why: 'spotted', foe: 99, def: foe.defId, pos: [40, 0, 480], team: 'blue', by: 'b' });
  tell({ t: 'ping', x: 10, z: 600, team: 'blue', by: 'b2' });
  tell({ t: 'artillery', x: 0, z: 400, r: 60, team: 'blue', by: 'b' });
  tell({ t: 'nuke', stage: 'inbound', team: 'blue', by: 'b2', vehicleId: near.id, pos: null });
  for (let i = 0; i < 5; i++) { me.kills++; tell({ t: 'kill', victimId: 50 + i, victimName: 'Kestrel', victimTeam: 'red', victimDef: foe.defId, killerId: v.id, killerName: 'b', killerTeam: 'blue', killerDef: id, weapon: 'PzGr. 39', cause: 'crew', assist: 'b2', pos: [0, 0, 0] }); }
  const spot = (x: number, y: number) => ({ x, y, visible: true }), base: HudFrame = {
    dt: 0.05, width: W, height: H, session: s, camera, me, vehicle: v, def, view: 'chase', thermal: false, aim: spot(900, 500), bore: spot(800, 450), pipper: air ? spot(780, 430) : null, zeroM: 300, pxPerMrad: 2, zoom: 4, ccip: air ? spot(820, 520) : null,
    bomb: air ? { altM: 1200, speedMs: 120, fallS: 14, hit: [0, 0, 500], armed: 4 } : null, lead: spot(840, 440), hovered: mate, losses: null, film: null, cruise: 3, keysHeld: { map: false, radio: false },
  };
  hud['threats'].add(foe.id, 2, 40, 0.4);
  hud['pen'].ready = true;
  for (const view of views) for (const keys of [{ map: false, radio: false }, { map: true, radio: false }]) for (let i = 0; i < 30; i++) {
    if (i === 15) camera.rotateZ(0.3).updateMatrixWorld();
    hud.draw({ ...base, view, keysHeld: keys });
  }
  more(hud, base);
  return [...found];
}

test('nothing on the interface of a tank makes the browser keep a large surface', () => {
  assert.deepEqual(drawn('tiger1', ['chase', 'sight', 'binocular', 'spectate']), []);
  assert.deepEqual(drawn('m1a2', ['chase', 'sight'], (hud, f) => {
    store.set({ mapMode: 'artillery' });
    hud.draw({ ...f, keysHeld: { map: true, radio: false } });
    hud.draw({ ...f, view: 'sight', thermal: true });
    store.set({ mapMode: 'off' });
  }), []);
});

test('nothing on the interface of an aircraft makes the browser keep a large surface', () => {
  assert.deepEqual(drawn('b29', ['chase', 'cockpit', 'bombsight', 'bombcam']), []);
  assert.deepEqual(drawn('ah64d', ['chase', 'cockpit']), []);
  assert.deepEqual(drawn('f16c', ['chase', 'cockpit'], (hud, f) => {
    const field = f.session.map.spawns.blue.airfield, def = f.def as AirDef, p = hud['pen'], cue = { text: 'Too low', tone: 'act' as const };
    const g = { leg: 'final', x: field.x, y: 0, z: field.z, dirX: 0, dirZ: 1, ahead: 1500, dist: 1500, across: 60, high: 40, slack: { across: 10, high: 10 }, speed: 120, want: 80, sink: 3, sinkMax: 4, wheels: def.gearHeight, gear: 'up', cue, need: null } as unknown as Guidance;
    for (const leg of ['final', 'flare', 'home'] as const) { drawFrames(p, f, { ...g, leg }); drawLanding(p, { ...g, leg }, null, 700); }
  }), []);
});
