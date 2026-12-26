import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import '../../src/view/vehicles/made/make.ts';
import type { VehicleLook } from '../../src/core/types/state.ts';
import { Muster, type MusterWish } from '../../src/view/scenes/muster.ts';
import { quietCanvas } from '../helpers/plain-canvas.ts';
import { make } from '../helpers/match-range.ts';

const WISH: MusterWish = { id: 't34_85', look: { foliage: 0, decal: null, paint: null } as unknown as VehicleLook, team: 'blue', point: 1, mix: null };
function shown() {
  const { sim, map } = make('ww2', { seed: 3 }), muster = new Muster({ ...quietCanvas(), addEventListener() {}, style: {} } as unknown as HTMLElement), cam = new PerspectiveCamera(38, 16 / 9, 0.25, 30000);
  muster.attach({ scene: new Scene(), map, sun: new Vector3(0.4, 0.8, 0.3).normalize(), destroyed: sim.world.destroyed, adopt() {} });
  const open = () => { muster.begin(); muster.show(WISH); }, turn = (n: number) => { for (let i = 0; i < n; i++) assert.ok(muster.pose(cam, 1 / 60, sim.world)); };
  return { muster, cam, open, turn };
}

test('a deploy screen without a size spoils only itself, not the next one', () => {
  const { muster, cam, open, turn } = shown(), sound = { ...muster.frame }, finite = () => Number.isFinite(cam.position.length() + cam.quaternion.length());
  open();
  Object.assign(muster.frame, { left: Infinity, right: -Infinity });
  turn(2);
  assert.ok(!finite());
  muster.end();
  Object.assign(muster.frame, sound);
  open();
  turn(2);
  assert.ok(finite());
});
test('a photograph that a lost graphics context cannot take is let go', () => {
  const { muster, cam, open, turn } = shown();
  let buffers = 0;
  const gl = {
    createBuffer: () => { buffers++; return {}; }, deleteBuffer: () => { buffers--; }, bindBuffer() {}, bufferData() {}, readPixels() {}, flush() {}, fenceSync: () => null,
    getSyncParameter: (sync: unknown) => { if (!sync) throw new TypeError('parameter 1 is not of type WebGLSync'); },
  };
  const renderer = { getContext: () => gl, domElement: { width: 1600, height: 900 }, setRenderTarget() {} } as unknown as WebGLRenderer;
  open();
  turn(60);
  cam.updateProjectionMatrix();
  let taken = 0;
  for (let i = 0; i < 3; i++) { const was = gl.createBuffer; gl.createBuffer = () => { taken++; return was(); }; muster.photograph(renderer, cam); gl.createBuffer = was; }
  assert.ok(taken > 0);
  assert.equal(buffers, 0);
});
