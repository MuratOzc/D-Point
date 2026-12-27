import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { PerspectiveCamera } from 'three';

class Field extends EventTarget {}
class Press extends Event { code: string; repeat = false; constructor(t: string, o: { code: string }) { super(t, { cancelable: true }); this.code = o.code; } }
class Click extends Event { button: number; constructor(t: string, o: { button: number }) { super(t, { cancelable: true }); this.button = o.button; } }
const top = new EventTarget(), page = Object.assign(new EventTarget(), { pointerLockElement: null, fullscreenElement: null, activeElement: null, hidden: false, hasFocus: () => true, exitPointerLock() {}, documentElement: { dataset: {} as Record<string, string>, clientHeight: 800, dispatchEvent: top.dispatchEvent.bind(top) } });
const plug = { pads: [] as (Gamepad | null)[] };
Object.assign(globalThis, { document: page, window: globalThis, HTMLInputElement: Field, HTMLTextAreaElement: Field, HTMLSelectElement: Field, KeyboardEvent: Press, MouseEvent: Click, WheelEvent: class extends Event {}, innerWidth: 1600, innerHeight: 900, addEventListener: top.addEventListener.bind(top), dispatchEvent: top.dispatchEvent.bind(top) });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userActivation: { isActive: false }, getGamepads: () => plug.pads } });
const clock = { ms: 1e6 };
mock.method(performance, 'now', () => clock.ms);
const { Input } = await import('../../src/play/input/Input.ts');
const { Pad, choosing, sayWheel } = await import('../../src/play/input/pad/Pad.ts');
const { aimCurve, crossed } = await import('../../src/play/input/pad/sticks.ts');
const { ACTIONS, REALMS, graspOf, keyLabel, noChoice, rivals } = await import('../../src/play/input/keys.ts');
const { BUTTONS, assignPad, cleanPad, padTable } = await import('../../src/play/input/pad/layout.ts');
const { shakeOf } = await import('../../src/play/input/pad/rumble.ts');
const { cleanSettings, store } = await import('../../src/play/store.ts');
const { nextBox } = await import('../../src/menu/nextBox.ts');

const DT = 1 / 60;
function rig(mode = 'solo', id = 'Pad (STANDARD GAMEPAD Vendor: 045e)', told = true, down?: number) {
  const input = new Input({} as HTMLElement), done = { menu: 0, stopped: 0, codes: [] as string[], steps: [] as string[] };
  input.onPress = (code) => { done.codes.push(code); };
  const overlays = { openMenu: () => { done.menu++; store.set({ escOpen: true }); } }, station = { view: 'chase', scoped: false, cruise: { stop: () => { done.stopped++; } } }, battle = { session: { mode }, vehicle: null };
  const pad = new Pad({ input, overlays, station, battle, camera: new PerspectiveCamera(), audio: { resume() {} }, isMine: () => false } as unknown as ConstructorParameters<typeof Pad>[0]);
  pad.menu = { step: (s) => { done.steps.push(s); }, turn() {}, rest() {}, aim: () => false, open: false };
  const gp = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: BUTTONS.map(() => ({ pressed: false, value: 0 })) };
  plug.pads = [gp as unknown as Gamepad];
  if (down !== undefined) gp.buttons[down] = { pressed: true, value: 1 };
  if (told) top.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: gp }));
  const set = (name: (typeof BUTTONS)[number], on: boolean) => { gp.buttons[BUTTONS.indexOf(name)] = { pressed: on, value: on ? 1 : 0 }; pad.update(DT); };
  return { input, pad, gp, done, set, end: () => { top.dispatchEvent(new Press('keydown', { code: 'F20' })); input.dispose(); Object.assign(pad, { sense() {}, echo: { doubles: () => false } }); } };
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

test('a controller is found without its event, wherever it sits, and looked for only now and then', () => {
  store.set({ screen: 'menu' });
  const r = rig('solo', undefined, false);
  r.gp.index = 2;
  let asked = 0;
  plug.pads = new Proxy([null, null, null, null] as (Gamepad | null)[], { get: (t, k) => { if (k === 'find') asked++; return Reflect.get(t, k); } });
  for (let i = 0; i < 60; i++) r.pad.update(DT);
  assert.ok(asked <= 3, `asked ${asked} times in a second`);
  plug.pads = [null, null, r.gp as unknown as Gamepad, null];
  for (let i = 0; i < 40; i++) r.pad.update(DT);
  assert.equal(store.get().pad, null, 'found is not used');
  r.set('Down', true);
  assert.deepEqual([store.get().pad, r.done.steps], ['xbox', ['down']]);
  r.end();
});

test('the press that shows the controller counts, even when it is over before the next frame', () => {
  store.set({ screen: 'menu' });
  const held = rig('solo', undefined, true, BUTTONS.indexOf('Down'));
  held.pad.update(DT);
  assert.deepEqual([store.get().pad, held.done.steps], ['xbox', ['down']]);
  held.end();
  const tapped = rig('solo', undefined, true, BUTTONS.indexOf('Down'));
  tapped.set('Down', false);
  assert.equal(store.get().pad, 'xbox');
  tapped.end();
});

/** What another program makes of the controller; answers whether the game heard it. */
function sent(type: string, more: object = {}): boolean {
  let heard = false;
  const ear = () => { heard = true; };
  top.addEventListener(type, ear);
  top.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { movementX: 12, movementY: 6, detail: 1, getModifierState: () => false }, more));
  top.removeEventListener(type, ear);
  return heard;
}
const pass = (r: ReturnType<typeof rig>, ms: number, each = () => {}) => { for (let t = 0; t < ms; t += 16) { clock.ms += 16; each(); r.pad.update(0.016); } };

test('a pointer that another program moves along with the stick neither takes over nor aims', () => {
  for (const screen of ['menu', 'deploy', 'battle'] as const) {
    store.set({ screen });
    const r = rig();
    let heard = 0;
    r.gp.axes[0] = 1;
    pass(r, 1000, () => { if (sent('mousemove')) heard++; });
    assert.deepEqual([store.get().pad, heard], ['xbox', 0], screen);
    r.gp.axes[0] = 0;
    pass(r, 250, () => { if (sent('mousemove')) heard++; });
    assert.deepEqual([store.get().pad, heard], ['xbox', 0], `${screen}, rolling out`);
    pass(r, 350);
    for (let i = 0; i < 3; i++) sent('mousemove');
    assert.equal(store.get().pad, null, 'a hand on the mouse takes over at once');
    r.end();
  }
});

test('clicks and keys made from a button are not heard, the same ones by hand are', () => {
  store.set({ screen: 'menu' });
  const r = rig();
  r.set('A', true);
  for (const [type, more] of [['pointerdown'], ['mousedown'], ['click'], ['keydown', { code: 'Enter' }], ['keydown', { code: 'ArrowDown' }]] as [string, object?][]) assert.ok(!sent(type, more), type);
  assert.ok(sent('click', { detail: 0 }), 'the menu itself clicks');
  assert.ok(sent('keyup', { code: 'Enter' }) && sent('mouseup'), 'nothing stays down');
  assert.ok(r.input.grip.doubled!(), 'nor does Escape made from a button open the menu');
  r.set('A', false);
  assert.equal(store.get().pad, 'xbox');
  assert.ok(sent('keydown', { code: 'KeyW' }));
  assert.equal(store.get().pad, null, 'a letter is always a hand');
  r.set('A', true);
  r.set('A', false);
  pass(r, 400);
  assert.ok(sent('mousedown'));
  assert.equal(store.get().pad, null);
  r.end();
});

test('a double that comes before the frame is known by the controller itself', () => {
  store.set({ screen: 'menu' });
  const r = rig();
  r.gp.buttons[0] = { pressed: true, value: 1 };
  assert.ok(!sent('mousedown'));
  assert.equal(store.get().pad, 'xbox');
  r.pad.update(DT);
  assert.deepEqual(r.done.steps, ['press']);
  r.end();
});

test('a stick that never rests does not lock the mouse out', () => {
  store.set({ screen: 'menu' });
  const r = rig();
  r.set('A', true);
  r.set('A', false);
  r.gp.axes[0] = 0.28;
  pass(r, 1500);
  for (let i = 0; i < 3; i++) sent('mousemove');
  assert.equal(store.get().pad, null);
  r.end();
  const worse = rig();
  worse.gp.axes[0] = 0.7;
  pass(worse, 5000);
  assert.equal(store.get().pad, 'xbox');
  sent('mousedown');
  assert.equal(store.get().pad, null, 'a click takes over from any stick');
  pass(worse, 500, () => { sent('mousemove'); });
  assert.equal(store.get().pad, null);
  worse.end();
});

test('the wheel the controller turns itself is not a hand on the mouse', () => {
  store.set({ screen: 'hangar' });
  const r = rig();
  r.set('A', true);
  sayWheel(document.documentElement, 90);
  assert.equal(store.get().pad, 'xbox');
  r.end();
});
