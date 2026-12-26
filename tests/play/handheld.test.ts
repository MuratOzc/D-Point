import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fullRatio, handheld } from '../../src/core/handheld.ts';
import type { Game } from '../../src/play/Game.ts';
import { touching } from '../../src/play/input/touching.ts';
import { store } from '../../src/play/store.ts';
import { watchTouch } from '../../src/play/touch/gate.ts';

interface Device { name: string; primary: 'coarse' | 'fine'; any: readonly string[]; hover: 'hover' | 'none'; phone: boolean; }
const DEVICES: Device[] = [
  { name: 'a phone', primary: 'coarse', any: ['coarse'], hover: 'none', phone: true },
  { name: 'a phone with a pen that hovers', primary: 'coarse', any: ['coarse', 'fine'], hover: 'hover', phone: true },
  { name: 'a laptop with a touch screen', primary: 'fine', any: ['fine', 'coarse'], hover: 'hover', phone: false },
  { name: 'a desktop', primary: 'fine', any: ['fine'], hover: 'hover', phone: false },
];
const fits = (d: Device, query: string): boolean => query.split(' and ').every((part) => {
  const [, what, value] = /^\((any-pointer|pointer|hover): ([a-z]+)\)$/.exec(part) ?? assert.fail(`unknown query ${part}`);
  return what === 'pointer' ? d.primary === value : what === 'hover' ? d.hover === value : d.any.includes(value!);
});

for (const d of DEVICES) test(`${d.name} gets the layout and the pictures of a ${d.phone ? 'phone' : 'PC'}`, () => {
  const marks = new Set<string>(), page = new EventTarget();
  Object.assign(globalThis, {
    window: Object.assign(page, { devicePixelRatio: 3 }), matchMedia: (q: string) => ({ matches: fits(d, q) }), addEventListener: page.addEventListener.bind(page),
    document: { documentElement: { toggleAttribute: (name: string, on: boolean) => { if (on) marks.add(name); else marks.delete(name); } }, querySelector: () => Object.assign(new EventTarget(), { querySelector: () => null }), addEventListener: () => {} },
    location: { pathname: '/', search: '' }, history: { state: null, replaceState: () => {}, pushState: () => {}, go: () => {} }, MutationObserver: class { observe() {} },
  });
  touching.on = false;
  store.set({ touch: false });
  watchTouch({ input: { release: () => {}, grip: { drop: () => {} } }, overlays: { takeMouse: () => {} } } as unknown as Game);
  const seen = { rule: handheld(), layout: marks.has('data-touch'), touch: store.get().touch, sharp: fullRatio() };
  touching.on = false;
  assert.deepEqual(seen, { rule: d.phone, layout: d.phone, touch: d.phone, sharp: d.phone ? 3 : 2 });
});
