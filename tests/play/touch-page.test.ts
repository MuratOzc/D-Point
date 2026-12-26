import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { repeat } from '../../src/play/input/repeat.ts';
import { Fingers, type Port } from '../../src/play/touch/fingers.ts';
import { followFingers } from '../../src/play/touch/follow.ts';
import { layoutOf } from '../../src/play/touch/layout.ts';
import { spendTap, watchTaps } from '../../src/play/touch/tap.ts';

const AREA = { w: 915, h: 412, left: 0, right: 0, top: 0, bottom: 0 }, PACE = { slow: 90, steps: 8, fast: 40 };
const event = (type: string, more: object) => Object.assign(new Event(type), more);

function glass() {
  const log: string[] = [], port: Port = {
    press: (a) => { log.push(`+${a}`); }, release: (a) => { log.push(`-${a}`); }, aim: (x, y) => { log.push(`aim ${x} ${y}`); },
    look: () => {}, tilt: (r, u) => { log.push(`tilt ${r} ${u}`); }, power: () => {}, chart: () => {},
  };
  const pad = new EventTarget(), fingers = new Fingers(port), stop = new AbortController();
  fingers.layout = layoutOf(AREA, 'tank', [{ id: 'zeroUp', place: 'zeroUp', act: 'zeroUp' }]);
  followFingers(pad, fingers, { down: (e) => fingers.start(e.pointerId, e.clientX, e.clientY, e.timeStamp), moved: () => {}, lifted: () => {} }, stop.signal);
  const send = (type: string, pointerId: number, clientX: number, clientY: number) => { const e = event(type, { pointerId, clientX, clientY }); assert.ok(!('getCoalescedEvents' in e)); pad.dispatchEvent(e); };
  return { log, send, button: fingers.layout.buttons[0]! };
}

test('fingers drag on a page without https, where a move has no getCoalescedEvents', () => {
  const { log, send } = glass();
  send('pointerdown', 1, 160, 300);
  send('pointermove', 1, 160, 250);
  send('pointerdown', 2, 500, 120);
  send('pointermove', 2, 490, 125);
  send('pointercancel', 1, 160, 250);
  assert.deepEqual(log, ['tilt 0 1', 'aim -10 5', 'tilt 0 0']);
});

test('a finger that slides off plus or minus lets go of it', () => {
  const { log, send, button } = glass(), x = button.x + button.w / 2, y = button.y + button.h / 2;
  send('pointerdown', 1, x, y);
  send('pointermove', 1, x + 5, y);
  assert.deepEqual(log, ['+zeroUp']);
  send('pointermove', 1, x - 60, y);
  send('pointermove', 1, x, y);
  send('pointerup', 1, x, y);
  assert.deepEqual(log, ['+zeroUp', '-zeroUp']);
});

test('a held step repeats after a pause, then faster, and stops at once', (t: TestContext) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let n = 0;
  const stop = repeat(() => { n++; }, PACE), after = (ms: number) => { for (let i = 0; i < ms; i++) t.mock.timers.tick(1); return n; };
  assert.equal(n, 1);
  assert.equal(after(330), 1, 'a tap is one step');
  assert.equal(after(10 + 7 * 90), 9);
  assert.equal(after(400), 19);
  stop();
  assert.equal(after(1000), 19);
});

test('one tap acts on one screen', () => {
  const page = new EventTarget(), control = () => { const e = { closest: () => e }; return e as unknown as Element; };
  const back = control(), below = control(), list = [back], clicked: unknown[] = [];
  watchTaps(page, () => list);
  page.addEventListener('click', (e) => { clicked.push(e.target); });
  const down = (pointerType: string) => page.dispatchEvent(event('pointerdown', { pointerType, isPrimary: true }));
  const click = (target: Element) => { const e = new Event('click', { cancelable: true }); Object.defineProperties(e, { target: { value: target }, isTrusted: { value: true } }); page.dispatchEvent(e); };
  down('touch'); click(back);
  assert.equal(clicked.length, 1, 'an ordinary tap arrives');
  down('touch'); spendTap(); click(back);
  assert.equal(clicked.length, 1, 'a tap that closed a panel does not press Back as well');
  down('touch'); list.push(below); click(below);
  assert.equal(clicked.length, 1, 'a control that came up under the finger is not pressed');
  down('touch'); click(below);
  assert.equal(clicked.length, 2);
  down('mouse'); spendTap(); click(back);
  assert.equal(clicked.length, 3, 'a mouse is left alone');
});
