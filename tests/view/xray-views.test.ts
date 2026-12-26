import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InstancedMesh, Mesh, PerspectiveCamera } from 'three';
import type { HitReport } from '../../src/core/types/hits.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { HitCam, type Board, type Picture, type Use } from '../../src/view/scenes/hitcam.ts';
import '../../src/view/vehicles/made/make.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { hush } from '../../src/view/xray/gpu.ts';
import { subject } from '../../src/view/xray/subject.ts';

hush(true);
Object.assign(globalThis, { window: { devicePixelRatio: 1 } });
const BOX: Record<Use, [number, number]> = { hit: [400, 250], replay: [391, 304], film: [1600, 900] }, DT = 1 / 60;
const pen: unknown = new Proxy(() => pen, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : pen), set: () => true });
Object.assign(globalThis, { ResizeObserver: class { observe() {} disconnect() {} } });

function look(p: Picture): string {
  const skin: unknown[] = [];
  p.subject.shell.traverseVisible((o) => { if (o instanceof Mesh) skin.push(o.id, [...o.matrixWorld.elements, ...(o instanceof InstancedMesh ? [o.count, ...o.instanceMatrix.array] : [])].reduce((n, x, i) => n + Math.round(x * 1e4) * (i + 1), 0)); });
  return JSON.stringify([p.t.toFixed(4), p.camera.fov, p.camera.projectionMatrix.elements, p.camera.matrixWorld.elements, p.options, p.alpha, p.w, p.h, p.px, p.fine, p.subject.def.id, p.subject.parts, p.round.visible && p.round.matrixWorld.elements, skin]);
}
class Desk implements Board {
  hold() {}
  ready() { return Promise.resolve(); }
  readonly seen: { by: unknown; look: string; fov: number; fine: number; w: number }[] = [];
  paint(by: object, p: Picture) { this.seen.push({ by, look: look(p), fov: p.camera.fov, fine: p.fine, w: p.w }); }
  copy() {}
  release() {}
  of(v: HitCam) { return this.seen.filter((x) => x.by === v).map((x) => x.look); }
}
function views() {
  const desk = new Desk(), view = (use: Use) => {
    const on = new Set<string>(), [clientWidth, clientHeight] = BOX[use];
    return new HitCam({ classList: { add: (...c: string[]) => { c.forEach((x) => on.add(x)); }, remove: (c: string) => on.delete(c), contains: (c: string) => on.has(c) }, style: {}, clientWidth, clientHeight, width: 0, height: 0, getContext: () => pen } as unknown as HTMLCanvasElement, use, desk);
  };
  return { desk, hit: view('hit'), replay: view('replay'), film: view('film') };
}
function report(id: number, victimDef: VehicleId, victimId: number): HitReport {
  const def = getDef(victimDef), track = def.modules.findIndex((m) => m.type === 'track_r'), half = def.dims[0] / 2, y = def.dims[1] * 0.4, plate = def.plates.find((p) => p.group === 'hull')!;
  return {
    id, time: 0, shooterId: 1, shooterName: 'A', shooterDef: 'm1a2', victimId, victimName: 'B', victimDef, shell: getDef('m1a2').weapons[0].ammo[0].shell.name, shellType: getDef('m1a2').weapons[0].ammo[0].shell.type, distM: 400, impactMs: 900, turretYaw: 0.3, gunPitch: 0.02,
    dir: [-1, 0, 0], entry: [half, y, 0], plates: [{ plateId: plate.id, name: 'Side', group: plate.group, material: plate.material, point: [half, y, 0], thicknessMm: 18, angleDeg: 0, effectiveMm: 18, penMm: 300, result: 'pen' }],
    parts: [{ kind: 'module', index: track, name: 'Right track', before: def.modules[track].hp, after: 0, killed: true }, { kind: 'crew', index: 0, name: 'Driver', before: 1, after: 0, killed: true }],
    rays: [{ from: [half, y, 0], to: [-half, y, 0], kind: 'core', hit: true }], outcome: 'kill', deathCause: 'crew', crewHp: def.crew.map((_, i) => (i ? 1 : 0)), moduleHp: def.modules.map((m, i) => (i === track ? 0 : m.hp)),
  };
}
const MINE = report(1, 't90m', 7), LATE = report(2, 'centauro', 8), DEATH = report(3, 'bmp2m', 1), eye = new PerspectiveCamera(40, 16 / 9);
eye.position.set(6, 3, 9);
const play = (v: HitCam, secs: number) => { for (let i = 0; i < secs * 60; i++) v.update(DT); };
function roll(film: HitCam, from: number, to: number) {
  for (let t = from; t < to; t += DT) { eye.position.x = 6 + t; eye.lookAt(0, 1, 0); eye.updateMatrixWorld(); film.follow(t, eye, 1); }
}
function alone(run: (v: ReturnType<typeof views>) => HitCam) {
  const v = views(), which = run(v);
  return v.desk.of(which);
}

test('the replay of my death looks the same after the kill cam as without it', () => {
  const plain = alone((v) => { v.replay.play(DEATH); play(v.replay, 4); return v.replay; });
  const v = views();
  v.film.load(DEATH, 2.1e6); v.film.show(); roll(v.film, 0, 5); v.film.stop();
  v.replay.play(DEATH); play(v.replay, 4);
  assert.equal(plain.length, 240);
  assert.deepEqual(v.desk.of(v.replay), plain);
  assert.deepEqual([...new Set(v.desk.seen.filter((x) => x.by === v.film).map((x) => x.fov))], [40]);
  assert.deepEqual([...new Set(v.desk.seen.filter((x) => x.by === v.replay).map((x) => x.fov))], [26]);
});

test('my last hits play on over my wreck while the kill cam is made ready, late ones too', () => {
  const run = (v: ReturnType<typeof views>, film: boolean): HitCam => {
    v.hit.play(MINE); play(v.hit, 0.8);
    if (film) v.film.load(DEATH, 2.1e6);
    play(v.hit, 0.7);
    v.hit.play(LATE); play(v.hit, 5);
    return v.hit;
  };
  const plain = alone((v) => run(v, false));
  assert.ok(plain.length >= 170 && plain.some((x) => x.includes('centauro')));
  assert.deepEqual(alone((v) => run(v, true)), plain);
});

test('a late hit of mine changes neither the kill cam nor the replay', () => {
  const run = (v: ReturnType<typeof views>, use: 'film' | 'replay', late: boolean): HitCam => {
    const view = v[use], on = (secs: number, from: number) => { if (use === 'film') roll(v.film, from, from + secs); else play(view, secs); };
    if (use === 'film') { v.film.load(DEATH, 2.1e6); v.film.show(); } else view.play(DEATH);
    on(1, 0);
    if (late) { v.hit.play({ ...LATE, victimDef: 'bmp2m' }); play(v.hit, 0.3); v.hit.stop(); }
    on(1, 1);
    return view;
  };
  for (const use of ['film', 'replay'] as const) assert.deepEqual(alone((v) => run(v, use, true)), alone((v) => run(v, use, false)), use);
});

test('the skin shows the damage of its own picture, not of the one before', () => {
  const v = views(), seek = (t: number): string => { v.replay.seek(t); return v.desk.of(v.replay).at(-1)!; };
  v.replay.play(DEATH);
  const whole = [seek(1), seek(1)], broken = [seek(8), seek(8)];
  assert.equal(whole[0], whole[1]);
  assert.equal(broken[0], broken[1]);
  assert.equal(seek(1), whole[0]);
});

test('the replay is drawn fine enough for its thin lines at every size of the box', () => {
  for (const [w, h, dpr, least] of [[391, 304, 1, 4], [469, 365, 1, 4], [469, 365, 1.5, 4], [469, 365, 2, 3], [625, 487, 1.5, 3], [938, 730, 1, 3]] as const) {
    Object.assign(globalThis, { window: { devicePixelRatio: dpr } });
    BOX.replay = [w, h];
    const v = views();
    v.replay.play(DEATH); v.replay.update(DT);
    const { fine, w: px } = v.desk.seen.at(-1)!;
    assert.ok(fine >= least && px === Math.round(w * dpr), `${w}x${h}@${dpr}: ${fine} times, ${px} px`);
  }
});

test('the outer hull of the X-ray shares its numbers with the model and nothing else, also after a barrel broke', () => {
  const s = subject('tiger1'), def = getDef('tiger1'), models = new Set([...getModel('tiger1').groups.values()].flatMap((p) => [...p.values()])), barrel = def.crew.length + def.modules.findIndex((m) => m.type === 'barrel');
  const check = () => { s.shell.traverse((o) => { if (o instanceof Mesh && o.visible) { assert.ok(!models.has(o.geometry)); assert.deepEqual(Object.keys(o.geometry.attributes), ['position', 'normal']); } }); };
  const hull = [...getModel('tiger1').groups.get('hull')!.values()][0].getAttribute('position');
  let shared = 0;
  s.shell.traverse((o) => { if (o instanceof Mesh && o.geometry.getAttribute('position').array === hull.array) { shared++; assert.notEqual(o.geometry.getAttribute('position'), hull); } });
  assert.equal(shared, 1);
  check();
  for (const damage of [1, 0]) { s.setPart(barrel, damage, 0, 0); s.pose(0, 0); check(); }
});
