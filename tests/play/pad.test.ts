import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { PerspectiveCamera } from 'three';

class Field extends EventTarget {}
class Press extends Event { code: string; repeat = false; constructor(t: string, o: { code: string }) { super(t, { cancelable: true }); this.code = o.code; } }
class Click extends Event { button: number; constructor(t: string, o: { button: number }) { super(t, { cancelable: true }); this.button = o.button; } }
const top = new EventTarget(), page = Object.assign(new EventTarget(), { pointerLockElement: null, fullscreenElement: null, activeElement: null, hidden: false, hasFocus: () => true, exitPointerLock() {}, documentElement: { dataset: {} as Record<string, string>, clientHeight: 800, dispatchEvent: top.dispatchEvent.bind(top) } });
const plug = { pads: [] as (Gamepad | null)[] };
Object.assign(globalThis, { document: page, window: globalThis, HTMLInputElement: Field, HTMLTextAreaElement: Field, HTMLSelectElement: Field, KeyboardEvent: Press, MouseEvent: Click, WheelEvent: class extends Event {}, innerWidth: 1600, innerHeight: 900, addEventListener: top.addEventListener.bind(top), dispatchEvent: top.dispatchEvent.bind(top) });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: { isActive: false }, getGamepads: () => plug.pads } });
const { Input } = await import('../../src/play/input/Input.ts');
const { Pad, choosing } = await import('../../src/play/input/pad/Pad.ts');
const { aimCurve, crossed } = await import('../../src/play/input/pad/sticks.ts');
const { ACTIONS, REALMS, graspOf, keyLabel, noChoice, rivals } = await import('../../src/play/input/keys.ts');
const { BUTTONS, assignPad, cleanPad, padTable } = await import('../../src/play/input/pad/layout.ts');
const { shakeOf } = await import('../../src/play/input/pad/rumble.ts');
const { cleanSettings, store } = await import('../../src/play/store.ts');
const { nextBox } = await import('../../src/menu/nextBox.ts');

const DT = 1 / 60;
function rig(mode = 'solo', id = 'Pad (STANDARD GAMEPAD Vendor: 045e)') {
  const input = new Input({} as HTMLElement), done = { menu: 0, stopped: 0, codes: [] as string[], steps: [] as string[] };
  input.onPress = (code) => { done.codes.push(code); };
  const overlays = { openMenu: () => { done.menu++; store.set({ escOpen: true }); } }, station = { view: 'chase', scoped: false, cruise: { stop: () => { done.stopped++; } } }, battle = { session: { mode }, vehicle: null };
  const pad = new Pad({ input, overlays, station, battle, camera: new PerspectiveCamera(), audio: { resume() {} }, isMine: () => false } as unknown as ConstructorParameters<typeof Pad>[0]);
  pad.menu = { step: (s) => { done.steps.push(s); }, turn() {}, rest() {} };
  const gp = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: BUTTONS.map(() => ({ pressed: false, value: 0 })) };
  plug.pads = [gp as unknown as Gamepad];
  top.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: gp }));
  const set = (name: (typeof BUTTONS)[number], on: boolean) => { gp.buttons[BUTTONS.indexOf(name)] = { pressed: on, value: on ? 1 : 0 }; pad.update(DT); };
  return { input, pad, gp, done, set, end: () => { top.dispatchEvent(new Press('keydown', { code: 'F20' })); input.dispose(); } };
}
beforeEach(() => { store.set({ screen: 'battle', escOpen: false, mapMode: 'off', settings: cleanSettings({}) }); });

test('the stick rests in its dead zone, is fine near the middle and quick at the edge', () => {
  assert.deepEqual(aimCurve(0.09, 0.09), [0, 0]);
  const at = (r: number) => aimCurve(r, 0)[0];
  assert.ok(at(0.14) < 0.01, 'no jump at the edge of the dead zone');
  assert.ok(at(0.5) < 0.2 && at(1) === 1, `half way gives ${at(0.5)}`);
  for (let r = 0.14; r < 0.93; r += 0.05) assert.ok(at(r + 0.05) > at(r));
  const [x, y] = aimCurve(0.6, 0.6);
  assert.ok(Math.abs(x - y) < 1e-9, 'the direction stays');
  assert.deepEqual(crossed(0.2, 1), [0, 1], 'full ahead does not steer');
  assert.ok(crossed(0.72, 0.72)[0] > 0.75, 'both ways at once stay strong');
});

test('aiming is as fast at 30 as at 144 frames a second, and the mouse setting plays no part', () => {
  const turned = (fps: number, sensitivity: number) => {
    const r = rig();
    store.set({ settings: { ...store.get().settings, sensitivity } });
    r.gp.axes[2] = 0.8;
    let sum = 0;
    for (let i = 0; i < fps; i++) { r.pad.update(1 / fps); sum += r.input.consume().dx * sensitivity; }
    r.end();
    return sum;
  };
  const slow = turned(30, 1);
  assert.ok(slow > 100);
  assert.ok(Math.abs(turned(144, 1) / slow - 1) < 1e-6);
  assert.ok(Math.abs(turned(60, 2.5) / slow - 1) < 1e-6);
});

test('the trigger fires as long as it is held, the stick drives by degrees, the shoulder gives second meanings', () => {
  const r = rig();
  r.set('RT', true);
  assert.ok(r.input.on('fire'));
  r.set('RT', false);
  assert.ok(!r.input.on('fire'));
  r.gp.axes[1] = -0.5;
  r.pad.update(DT);
  const half = r.input.axis('forward', 'back');
  assert.ok(half > 0.3 && half < 0.7, `half a push gives ${half}`);
  r.gp.axes[1] = 0;
  r.set('LB', true);
  r.set('X', true);
  assert.equal(r.done.codes.at(-1), 'Pad2X');
  assert.ok(r.input.down('artillery') && !r.input.down('range'));
  r.set('LB', false);
  r.set('X', false);
  assert.ok(!r.input.down('artillery'), 'nothing hangs when the shoulder is let go first');
  r.set('LB', true);
  r.set('RT', true);
  assert.ok(r.input.on('fire'), 'a button without a second meaning keeps its first');
  r.end();
});

test('a button that chose something in a menu does nothing in the battle until it is let go', () => {
  store.set({ screen: 'deploy' });
  const r = rig();
  r.set('A', true);
  assert.deepEqual(r.done.steps, ['press']);
  store.set({ screen: 'battle' });
  r.pad.update(DT);
  assert.ok(!r.input.down('repair'));
  r.set('A', false);
  r.set('A', true);
  assert.ok(r.input.down('repair'));
  r.end();
});

test('the shoulder held while a button is chosen does not turn the page afterwards', () => {
  const r = rig();
  store.set({ screen: 'menu' });
  r.set('A', true);
  r.set('A', false);
  r.done.steps.length = 0;
  choosing.on = true;
  r.set('LB', true);
  r.set('RT', true);
  choosing.on = false;
  r.set('RT', false);
  r.set('LB', false);
  assert.deepEqual(r.done.steps, []);
  r.set('LB', true);
  assert.deepEqual(r.done.steps, ['before']);
  r.end();
});

test('buttons are shown while the controller is used, keys as soon as another hand moves', () => {
  const r = rig('solo', 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)');
  assert.equal(keyLabel('smoke'), 'G', 'plugged in is not used');
  r.set('A', true);
  assert.deepEqual([keyLabel('smoke'), keyLabel('range'), graspOf('sight'), store.get().pad, r.input.grip.resting], ['Circle', 'Square', 'hold', 'ps', true]);
  const still = Object.assign(new Event('mousemove'), { movementX: 3, movementY: 2, getModifierState: () => false });
  top.dispatchEvent(still);
  assert.equal(store.get().pad, 'ps', 'a table that shakes is not a hand');
  top.dispatchEvent(new Press('keydown', { code: 'KeyW' }));
  assert.deepEqual([keyLabel('smoke'), graspOf('sight'), store.get().pad, r.input.down('repair')], ['G', 'toggle', null, false]);
  r.pad.update(DT);
  assert.equal(store.get().pad, null, 'a button still down does not take over again');
  r.end();
});

test('without its controller a tank neither drives nor fires, and the battle against bots stops', () => {
  for (const mode of ['solo', 'online']) {
    store.set({ escOpen: false });
    const r = rig(mode);
    r.gp.axes[1] = -1;
    r.set('RT', true);
    assert.deepEqual([r.input.on('fire'), r.input.axis('forward', 'back')], [true, 1]);
    plug.pads = [null];
    r.pad.update(DT);
    assert.deepEqual([r.input.on('fire'), r.input.axis('forward', 'back'), r.done.stopped, r.done.menu], [false, 0, 1, mode === 'solo' ? 1 : 0]);
    r.end();
  }
});

test('the layout has no clash, a changed button is kept, nonsense is dropped', () => {
  const table = padTable(noChoice());
  for (const r of REALMS) for (const a of ACTIONS) for (const c of a[r] ? table[r][a.id]! : []) assert.deepEqual(rivals(table, { realm: r, id: a.id }, c), [], `${a.id} on ${c}`);
  const { keys, lost } = assignPad(noChoice(), { realm: 'ground', id: 'smoke' }, 'PadX');
  assert.deepEqual([keys.ground, lost], [{ smoke: ['PadX'], range: [] }, [{ realm: 'ground', id: 'range' }]]);
  assert.deepEqual(cleanSettings({ padKeys: keys }).padKeys, keys);
  assert.deepEqual(cleanPad({ ground: { smoke: ['KeyG', 'PadLB'], fire: ['Pad2RT'] } }).ground, { smoke: [], fire: ['Pad2RT'] });
});

test('in a menu the mark goes to the nearest neighbour and never sideways to what stands below', () => {
  const box = (left: number, top: number, w = 100, h = 30) => ({ left, top, right: left + w, bottom: top + h });
  const grid = [box(0, 0), box(120, 0), box(0, 50), box(120, 50), box(0, 100, 320)];
  assert.deepEqual([nextBox(grid[0]!, grid, 'right'), nextBox(grid[0]!, grid, 'down'), nextBox(grid[3]!, grid, 'left'), nextBox(grid[2]!, grid, 'down'), nextBox(grid[4]!, grid, 'up')], [1, 2, 2, 4, 3]);
  assert.equal(nextBox(grid[1]!, grid, 'right'), -1);
  assert.equal(nextBox(grid[0]!, grid, 'up'), -1);
});

test('a big gun and a near bomb shake more than a machine gun and a far one', () => {
  const shot = (caliberMm: number) => shakeOf({ t: 'shot', vehicleId: 1, shell: { caliberMm, velocity: 800 } } as never, 1, () => false, null)!, blast = (m: number) => shakeOf({ t: 'explosion', pos: [m, 0, 0], tntKg: 50 } as never, 1, () => false, { x: 0, y: 0, z: 0 } as never);
  assert.ok(shot(120).heavy > shot(75).heavy && shot(75).heavy > shot(8).heavy);
  assert.ok(blast(10)!.heavy > blast(60)!.heavy);
  assert.equal(blast(900), null);
  assert.equal(shakeOf({ t: 'shot', vehicleId: 2, shell: { caliberMm: 120, velocity: 800 } } as never, 1, () => false, null), null);
});
