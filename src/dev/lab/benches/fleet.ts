import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Climate, VehicleId } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import { getDef, isSled, roster } from '../../../content/index.ts';
import { cleanLook } from '../../../content/looks.ts';
import { atmo } from '../../../view/env/air.ts';
import { createRig } from '../../../view/vehicles/index.ts';
import { setEraSpent } from '../../../battle/damage/index.ts';
import { thermalUniform } from '../../../view/vehicles/kit.ts';
import { setTheatre } from '../../../view/vehicles/livery.ts';
import { viewer } from '../../../view/vehicles/lod.ts';
import { loadSkin } from '../../../view/vehicles/skin.ts';
import type { Bench } from '../main.ts';

export default async function run({ scene, camera, renderer, params, onFrame }: Bench): Promise<void> {
  const cellsAsked = (params.get('ids') ?? roster('ww2').filter((d) => d.kind === 'ground' && !isSled(d)).map((d) => d.id).join()).split(',').map((s) => {
    const [id, ...own] = s.split('~') as [VehicleId, ...string[]], mine = new Map([...params, ...own.map((o) => o.split('=') as [string, string])]);
    return { id, get: (k: string) => mine.get(k), num: (k: string, d: number) => Number(mine.get(k) ?? d) };
  });
  const num = (k: string, d: number) => Number(params.get(k) ?? d), crowd = num('crowd', 0), asked = crowd ? Array.from({ length: crowd }, (_, i) => cellsAsked[i % cellsAsked.length]) : cellsAsked;
  await loadSkin();
  scene.background = new THREE.Color(0x8d979c);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment()).texture;
  scene.environmentIntensity = 0.55;
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.4), back = new THREE.DirectionalLight(0xfff1dc, 0.9), wide = crowd ? 60 : 7;
  sun.position.set(-9, 14, 11).multiplyScalar(crowd ? 6 : 1);
  back.position.set(9, 8, -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, far: wide * 9 });
  sun.shadow.normalBias = 0.02;
  const ground = new THREE.MeshStandardMaterial({ color: 0x6f6a5e, roughness: 1 }), floor = new THREE.Mesh(new THREE.CircleGeometry(crowd ? 900 : 80, 64).rotateX(-Math.PI / 2), ground);
  floor.receiveShadow = true;
  scene.add(sun, back, floor);
  viewer.scale = 900;
  const cells = asked.map(({ id, get, num }) => {
    setTheatre((get('climate') ?? 'temperate') as Climate);
    const def = getDef(id), rig = createRig(id, cleanLook({ foliage: num('foliage', 0) as 0, decal: get('art') ?? null }, def.kind));
    scene.add(rig.root);
    const state = {
      id: 1, defId: id, alive: true, pos: new THREE.Vector3(0, def.kind === 'air' ? def.gearHeight : 0, 0), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), stick: new THREE.Vector3(),
      turretYaw: (num('turret', 0) * Math.PI) / 180, gunPitch: (num('gun', 0) * Math.PI) / 180, trackL: num('drive', 0), trackR: num('drive', 0), throttle: 0, fire: 0, afterburner: false, gearDown: true,
      modules: def.modules.map((m) => ({ hp: get('lost') && m.type === 'track_l' ? 0 : m.hp, max: m.hp })), crew: def.crew.map((_, i) => ({ hp: i < num('out', 0) ? 0 : 1, max: 1 })),
    } as unknown as VehicleState;
    setEraSpent(state, def.plates.flatMap((p, i) => (p.material === 'era' ? [i] : [])).slice(0, num('spent', 0)).filter((_, i) => i % 3 === 0));
    if (get('far')) { viewer.pos.set(0, 1, num('far', 60)); rig.enlist(true); }
    if (get('wreck')) { rig.setWreck(get('wreck')!); state.alive = false; }
    return { def, rig, state, get, num };
  });
  if (crowd) { together(cells); return; }
  const views = (params.get('v') ?? '35,14,10').split(';').map((v) => v.split(',').map(Number)), total = cells.length * views.length, cols = num('cols', Math.ceil(Math.sqrt(total))), rows = Math.ceil(total / cols);
  const size = new THREE.Vector2(), look = new THREE.Vector3();
  let said = false;
  camera.near = 0.05;
  onFrame((dt) => {
    renderer.getSize(size);
    renderer.setScissorTest(true);
    for (const c of cells) { if (c.get('far')) viewer.pos.set(0, 1, c.num('far', 60)); c.rig.update(c.state, dt, () => 0); }
    cells.forEach((c, n) => {
      for (const [k, v] of [['wet', 32], ['puddles', 33], ['cover', 34], ['rain', 35], ['snow', 43], ['dust', 47]] as const) atmo[v] = c.num(k, 0);
      thermalUniform.value = c.num('thermal', 0);
      ground.color.set(c.get('climate') === 'snow' ? 0xb9c0c6 : 0x6f6a5e);
      views.forEach(([yaw = 35, pitch = 14, dist = 10, x = 0, y = c.def.dims[1] * 0.42, z = 0], m) => {
        const i = n * views.length + m, w = size.x / cols, h = size.y / rows, a = (yaw * Math.PI) / 180, b = (pitch * Math.PI) / 180, left = (i % cols) * w, low = size.y - (Math.floor(i / cols) + 1) * h;
        for (const o of cells) o.rig.root.visible = o === c;
        renderer.setViewport(left, low, w, h);
        renderer.setScissor(left, low, w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        look.set(x, y, z);
        camera.position.set(Math.sin(a) * Math.cos(b) * dist, Math.sin(b) * dist, Math.cos(a) * Math.cos(b) * dist).add(look);
        camera.lookAt(look);
        renderer.render(scene, camera);
        if (!said && m === 0) console.log(`[lab] ${c.def.id}: ${renderer.info.render.triangles} triangles, ${renderer.info.render.calls} draws with shadow and floor`);
      });
    });
    said = true;
  });

  function together(all: typeof cells) {
    const AGAIN = 10, LAST = 360, timer = new GpuTimer(renderer);
    all.forEach((c, i) => {
      const t = i / Math.max(1, all.length - 1), d = 10 * 40 ** t, side = ((i * 0.618) % 1) - 0.5;
      c.state.pos.set(side * d * 0.95, c.state.pos.y, -d);
      c.state.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.9);
      Object.assign(c.state, { trackL: 6, trackR: 6 });
      viewer.pos.set(0, 3, 0);
      c.rig.root.position.copy(c.state.pos);
      c.rig.enlist(true);
    });
    sun.target.position.set(0, 0, -45);
    sun.position.add(sun.target.position);
    scene.add(sun.target);
    camera.position.set(0, 3, 0);
    camera.lookAt(0, 0, -40);
    viewer.scale = (innerHeight / 2) * camera.projectionMatrix.elements[5];
    let n = 0, cpu = 0, cost = [0, 0];
    onFrame((dt) => {
      const t0 = performance.now();
      for (const c of all) c.rig.update(c.state, dt, () => 0);
      if (n > 60 && n < LAST) cpu += performance.now() - t0;
      const slot = n < LAST ? n % 2 : 0, timed = n > 60 && n < LAST;
      for (const c of all) c.rig.root.visible = slot === 0;
      if (timed) timer.begin(slot);
      for (let k = timed ? AGAIN : 1; k > 0; k--) renderer.render(scene, camera);
      if (timed) timer.end();
      if (n < 2) cost[slot] = renderer.info.render.triangles;
      if (n === 1) console.log(`[lab] crowd: ${all.length} vehicles, ${cost[0] - cost[1]} triangles with shadows`);
      if (++n === LAST) for (const q of [0.05, 0.1, 0.25, 0.5]) console.log(`[lab] crowd ${innerWidth}x${innerHeight}: ${((timer.at(0, q) - timer.at(1, q)) / AGAIN).toFixed(2)} ms GPU at quantile ${q}, ${(cpu / (LAST - 61)).toFixed(2)} ms CPU to update`);
    });
  }
}

class GpuTimer {
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: { TIME_ELAPSED_EXT: number } | null;
  private readonly wait: { q: WebGLQuery; slot: number }[] = [];
  private readonly ms: number[][] = [[], []];
  constructor(r: THREE.WebGLRenderer) { this.gl = r.getContext() as WebGL2RenderingContext; this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!this.ext) console.log('[lab] no gpu timer'); }
  begin(slot: number) {
    if (!this.ext) return;
    const q = this.gl.createQuery();
    this.wait.push({ q, slot });
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
  }
  end() {
    if (!this.ext) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    while (this.wait.length && this.gl.getQueryParameter(this.wait[0].q, this.gl.QUERY_RESULT_AVAILABLE)) { const w = this.wait.shift()!; this.ms[w.slot].push(this.gl.getQueryParameter(w.q, this.gl.QUERY_RESULT) / 1e6); this.gl.deleteQuery(w.q); }
  }
  at(slot: number, q: number) { const s = this.ms[slot].sort((a, b) => a - b); return s[Math.floor((s.length - 1) * q)] ?? 0; }
}
