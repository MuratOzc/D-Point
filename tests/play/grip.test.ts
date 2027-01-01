import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

class Field extends EventTarget {}
const page = Object.assign(new EventTarget(), { pointerLockElement: null as unknown, fullscreenElement: null, hasFocus: () => true, exitPointerLock: () => { page.pointerLockElement = null; page.dispatchEvent(new Event('pointerlockchange')); } });
const top = new EventTarget(), activation = { isActive: true };
Object.assign(globalThis, { document: page, window: globalThis, HTMLInputElement: Field, HTMLTextAreaElement: Field, HTMLSelectElement: Field, addEventListener: top.addEventListener.bind(top), dispatchEvent: top.dispatchEvent.bind(top) });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: activation } });
const { Grip } = await import('../../src/play/input/Grip.ts');

test('a lost mouse is reported once, also when the clock ticks before the browser tells', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  let refuse = false;
  const canvas = { requestPointerLock: () => { if (refuse) return Promise.reject(new Error('too soon')); page.pointerLockElement = canvas; return Promise.resolve(); } };
  for (const active of [true, false]) for (const ticks of [0, 1, 3]) {
    const stop = new AbortController(), grip = new Grip(canvas as unknown as HTMLElement, stop.signal);
    let lost = 0;
    grip.onLost = () => { lost++; };
    refuse = false;
    activation.isActive = true;
    grip.want();
    await new Promise((r) => setImmediate(r));
    assert.equal(grip.state, 'held');
    activation.isActive = active;
    refuse = true;
    page.pointerLockElement = null;
    for (let i = 0; i < ticks; i++) { mock.timers.tick(120); await new Promise((r) => setImmediate(r)); }
    page.dispatchEvent(new Event('pointerlockchange'));
    assert.equal(lost, 1, `${ticks} ticks, ${active ? 'fresh' : 'old'} click: reported ${lost} times`);
    assert.equal(grip.waiting, true);
    stop.abort();
    assert.equal(grip.state, 'free');
  }
  mock.timers.reset();
});

test('the mouse is not asked for while the Escape that closed the menu is still down', async () => {
  mock.timers.enable({ apis: ['setInterval'] });
  activation.isActive = true;
  let asked = 0;
  const canvas = { requestPointerLock: () => { asked++; page.pointerLockElement = canvas; return Promise.resolve(); } };
  const stop = new AbortController(), grip = new Grip(canvas as unknown as HTMLElement, stop.signal), key = (type: string) => top.dispatchEvent(Object.assign(new Event(type), { code: 'Escape' }));
  key('keydown');
  grip.want();
  for (let i = 0; i < 4; i++) { mock.timers.tick(120); await new Promise((r) => setImmediate(r)); }
  assert.equal(asked, 0);
  assert.equal(grip.state, 'asking');
  key('keyup');
  await new Promise((r) => setImmediate(r));
  assert.equal(asked, 1);
  assert.equal(grip.state, 'held');
  stop.abort();
  mock.timers.reset();
});

test('full screen is asked for once for each tap, and only the switch of the player declines it', async () => {
  let asked = 0, left = 0;
  const show = (on: unknown) => { page.fullscreenElement = on as null; page.dispatchEvent(new Event('fullscreenchange')); };
  Object.assign(page, { documentElement: { requestFullscreen: async () => { asked++; await null; show({}); } }, exitFullscreen: async () => { show(null); } });
  const stop = new AbortController(), grip = new Grip({} as HTMLElement, stop.signal);
  grip.onLeftFull = () => { left++; };
  await Promise.all([grip.setFull(true), grip.setFull(true)]);
  assert.deepEqual([asked, grip.full, grip.declined], [1, true, false]);
  show(null);
  assert.deepEqual([left, grip.declined], [1, false], 'a swipe out of it may be undone by the next tap');
  await grip.setFull(true);
  await grip.setFull(false);
  assert.deepEqual([asked, left, grip.full, grip.declined], [2, 1, false, true]);
  await grip.setFull(true);
  assert.equal(grip.declined, false);
  stop.abort();
});
