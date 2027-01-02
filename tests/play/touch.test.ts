import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codesOf, graspOf, hits, keyLabel, tiltOf } from '../../src/play/input/keys.ts';
import { hand } from '../../src/play/input/pad/layout.ts';
import { codeFor, touching } from '../../src/play/input/touching.ts';
import { Fingers, heightOf, powerAt, shape, type Port } from '../../src/play/touch/fingers.ts';
import { buttonAt, layoutOf, type Area, type Button, type Hand, type Place, type Wish } from '../../src/play/touch/layout.ts';

const area = (w: number, h: number, left = 0, right = 0, bottom = 0): Area => ({ w, h, left, right, top: 0, bottom });
const SCREENS: Record<string, Area> = { iphone: area(844, 390, 47, 47, 21), android: area(915, 412, 32), small: area(667, 375), low: area(800, 360), tablet: area(1180, 820, 0, 0, 20), bigTablet: area(1366, 1024, 0, 0, 20) };
const wish = (id: string, place = id as Place): Wish => ({ id, place, act: 'fire' }), ALWAYS = ['pause', 'talk', 'map', 'scores'].map((x) => wish(x));
const MOST: Partial<Record<Hand, Wish[]>> = {
  tank: [...ALWAYS, ...['fire', 'fire2', 'sight', 'mg', 'smoke', 'range', 'magnify', 'zeroDown', 'zeroUp'].map((x) => wish(x)), ...[1, 2, 3, 4].map((n) => wish(`round${n}`, 'round')), wish('repair', 'need'), wish('tow', 'need'), wish('thermal', 'need')],
  plane: [...ALWAYS, ...['fire', 'fire2', 'drop', 'salvo', 'lock', 'smoke'].map((x) => wish(x)), ...[1, 2, 3, 4].map((n) => wish(`store${n}`, 'round')), wish('gear', 'need'), wish('flaps', 'need'), wish('leave', 'need')],
  heli: [...ALWAYS, ...['fire', 'fire2', 'drop', 'store', 'salvo', 'smoke'].map((x) => wish(x)), wish('hover', 'need'), wish('leave', 'need')],
  ride: ['pause', 'before', 'next', 'deploy'].map((x) => wish(x)),
};
const apart = (a: Button, b: Button) => (a.round && b.round ? Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) >= (a.w + b.w) / 2 : a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);

test('on every screen all buttons are large enough, clear of the notch and of each other', () => {
  for (const [name, a] of Object.entries(SCREENS)) for (const [hand, wishes] of Object.entries(MOST)) {
    const { buttons, slider } = layoutOf(a, hand as Hand, wishes), list = slider ? [...buttons, { ...buttons[0]!, ...slider, id: 'slider', round: false }] : buttons;
    for (const [i, b] of list.entries()) {
      const at = `${name} ${hand} ${b.id}`;
      assert.ok(Math.min(b.w, b.h) >= 44, `${at} is ${b.w} by ${b.h}`);
      assert.ok(b.x >= a.left && b.y >= a.top && b.x + b.w <= a.w - a.right && b.y + b.h <= a.h - a.bottom, `${at} leaves the screen: ${b.x.toFixed()}, ${b.y.toFixed()}`);
      for (const o of list.slice(i + 1)) assert.ok(apart(b, o), `${at} covers ${o.id}`);
    }
  }
});

test('a thumb at the edge reaches everything that a fight needs', () => {
  const RARE = new Set(['pause', 'talk', 'map', 'scores']);
  for (const [name, a] of Object.entries(SCREENS)) for (const hand of ['tank', 'plane', 'heli'] as const) {
    const l = layoutOf(a, hand, MOST[hand]!), fire = l.buttons.find((b) => b.id === 'fire')!, home = l.stick?.y ?? l.slider!.y + l.slider!.h * 0.6;
    for (const b of l.buttons) {
      if (RARE.has(b.id)) continue;
      const x = b.x + b.w / 2, y = b.y + b.h / 2, right = Math.hypot(a.w - a.right - x, fire.y + fire.h / 2 - y), left = Math.hypot(x - a.left, home - y);
      assert.ok(Math.min(left, right) < (b.place === 'round' ? 410 * l.unit : 350), `${name} ${hand} ${b.id}: ${Math.min(left, right).toFixed()} px from the nearer thumb`);
    }
  }
});

function hands() {
  const log: string[] = [], tilt = [0, 0], port: Port = {
    press: (a) => { log.push(`+${a}`); }, release: (a) => { log.push(`-${a}`); }, aim: (x, y) => { log.push(`aim ${x} ${y}`); }, look: (on) => { log.push(on ? 'look' : 'ahead'); },
    tilt: (r, u) => { tilt[0] = r; tilt[1] = u; }, power: (s) => { log.push(`power ${s.toFixed(2)}`); }, chart: (_x, _y, up) => { log.push(up ? 'picked' : 'pointed'); },
  };
  return { fingers: new Fingers(port), log, tilt };
}
const middle = (l: ReturnType<typeof layoutOf>, id: string): [number, number] => { const b = l.buttons.find((q) => q.id === id)!; return [b.x + b.w / 2, b.y + b.h / 2]; };

test('driving, aiming and firing go on at the same time, each with its own finger', () => {
  const { fingers, log, tilt } = hands(), l = fingers.layout = layoutOf(SCREENS.iphone!, 'tank', MOST.tank!);
  fingers.start(1, 160, 300, 0);
  fingers.move(1, 160, 250, 16);
  assert.deepEqual(tilt, [0, 1]);
  fingers.start(2, 500, 120, 20);
  fingers.move(2, 490, 125, 36);
  fingers.start(3, ...middle(l, 'fire2'), 40);
  fingers.start(4, ...middle(l, 'fire'), 41);
  fingers.move(4, middle(l, 'fire')[0] + 6, middle(l, 'fire')[1], 50);
  fingers.end(3);
  assert.deepEqual(log, ['aim -10 5', '+fire', '+fire', 'aim 6 0'], 'the gun goes on firing while one of its two buttons is held');
  fingers.end(4);
  assert.equal(log.at(-1), '-fire');
  assert.deepEqual(tilt, [0, 1]);
  fingers.end(1, true);
  assert.deepEqual([tilt, fingers.stick], [[0, 0], null], 'a finger the system takes away stops the tank too');
});

test('a second finger on the picture looks around while the first one rests', () => {
  const { fingers, log } = hands();
  fingers.layout = layoutOf(SCREENS.iphone!, 'tank', MOST.tank!);
  fingers.start(1, 520, 120, 0);
  fingers.start(2, 440, 100, 10);
  fingers.move(1, 530, 120, 20);
  fingers.move(2, 445, 100, 20);
  fingers.end(2);
  fingers.move(1, 532, 120, 30);
  assert.deepEqual(log, ['look', 'aim 5 0', 'ahead', 'aim 2 0']);
});

test('the stick stays where the thumb landed, however far it slides, and forgives a crooked push', () => {
  const { fingers, tilt } = hands(), l = fingers.layout = layoutOf(SCREENS.android!, 'tank', MOST.tank!), r = l.stick!.r;
  fingers.start(1, 200, 330, 0);
  assert.deepEqual([fingers.stick!.x, fingers.stick!.y], [200, 330]);
  fingers.move(1, 200 + r * 0.15, 330 - r * 0.9, 16);
  assert.deepEqual(tilt, [0, 1], 'a little to the side is still straight on');
  fingers.move(1, 200, 330 - r * 3, 32);
  assert.deepEqual([fingers.stick!.x, fingers.stick!.y, tilt[1]], [200, 330, 1]);
  fingers.move(1, 200 + r * 0.4, 330 - r * 3, 40);
  assert.deepEqual(tilt, [0, 1], 'a far thumb may be a little crooked too');
  fingers.move(1, 200, 330, 48);
  assert.deepEqual(tilt.map(Math.abs), [0, 0], 'back where it landed the tank stops');
  fingers.move(1, 200, 330 + r, 56);
  assert.deepEqual([fingers.stick!.y, tilt[1]], [330, -1]);
  assert.equal(shape(0.1), 0);
});

test('buttons that come and go never leave a key pressed', () => {
  const { fingers, log } = hands(), full = layoutOf(SCREENS.iphone!, 'tank', MOST.tank!);
  fingers.layout = full;
  fingers.start(1, ...middle(full, 'repair'), 0);
  fingers.layout = layoutOf(SCREENS.iphone!, 'tank', ALWAYS);
  fingers.clear();
  assert.deepEqual([log, fingers.pressed.size, fingers.resting], [['+fire', '-fire'], 0, true]);
});

test('the throttle reads back what it was set to, and full power is easy to find', () => {
  const s = { y: 100, h: 240 };
  for (const p of [0, 0.3, 0.7, 1, 1.1]) assert.ok(Math.abs(powerAt(s, heightOf(s, p)) - p) < 1e-9, String(p));
  assert.deepEqual([powerAt(s, 339), powerAt(s, 20), powerAt(s, heightOf(s, 0.97))], [0, 1.1, 1]);
});

test('a small button is hit a little beside it, and the nearest of two wins', () => {
  const l = layoutOf(SCREENS.iphone!, 'tank', MOST.tank!), a = l.buttons.find((b) => b.id === 'zeroUp')!;
  assert.equal(buttonAt(l, a.x - 4, a.y + 10)?.id, 'zeroUp');
  assert.equal(buttonAt(l, a.x - 14, a.y + 10), null);
});

test('a finger needs none of the chosen keys, and with keys nothing is different', () => {
  assert.ok(hits(codeFor('smoke'), 'smoke', 'ground') && !hits(codeFor('smoke'), 'repair', 'ground') && !codesOf('smoke').includes(codeFor('smoke')));
  assert.deepEqual([graspOf('map'), keyLabel('repair')], ['hold', 'F']);
  touching.on = true;
  assert.deepEqual([graspOf('map'), graspOf('sight'), graspOf('fire'), keyLabel('repair')], ['toggle', 'toggle', 'hold', 'Repair']);
  touching.on = false;
});

test('a finger and a controller speak in turn and push the same controls', () => {
  hand.on = true;
  try {
    const button = keyLabel('smoke', 'ground');
    assert.equal(tiltOf(new Map([['PadLsUp', 0.6]]), 'forward', 'ground'), 0.6);
    hand.on = false; touching.on = true;
    assert.equal(keyLabel('smoke', 'ground'), 'Smoke');
    assert.notEqual(button, 'Smoke');
    assert.equal(tiltOf(new Map([[codeFor('forward'), 0.4]]), 'forward', 'ground'), 0.4);
    touching.on = false;
    assert.equal(keyLabel('smoke', 'ground'), 'G');
  } finally { hand.on = touching.on = false; }
});
