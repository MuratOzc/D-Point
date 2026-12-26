import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WayBack } from '../../src/play/touch/back.ts';

const rest = () => new Promise((r) => setTimeout(r, 30));

function phone() {
  const list: unknown[] = ['other site', null], open: string[] = [], steps: string[] = [];
  let at = 1, tapped = false;
  const past = {
    get state() { return list[at]; },
    pushState(state: unknown) { assert.ok(tapped, 'an entry is added only on a tap'); list.splice(++at, Infinity, state); },
    replaceState(state: unknown) { list[at] = state; },
    go(by: number) { setTimeout(() => { at += by; way.arrived(); }, 1); },
  } as unknown as History;
  const way = new WayBack(past, { home: () => !open.length, step: () => { steps.push(open.pop() ?? 'nothing'); } });
  return {
    list, open, steps, outside: () => at === 0,
    tap: async (page: string) => { open.push(page); tapped = true; way.settle(true); tapped = false; await rest(); },
    close: async () => { open.pop(); way.settle(); await rest(); },
    back: async () => { at--; if (at > 0) way.arrived(); await rest(); },
  };
}

test('the back button of a phone closes one thing at a time and leaves from the main menu at once', async () => {
  const p = phone();
  await p.tap('settings');
  await p.tap('more graphics');
  await p.back();
  assert.deepEqual(p.open, ['settings']);
  await p.back();
  assert.deepEqual([p.open, p.steps, p.outside()], [[], ['more graphics', 'settings'], false]);
  await p.back();
  assert.ok(p.outside());
});

test('the history never grows by more than one entry', async () => {
  const p = phone();
  for (let i = 0; i < 5; i++) { await p.tap('solo'); await p.tap('battle'); await p.back(); await p.close(); }
  assert.equal(p.list.length, 3);
  await p.back();
  assert.ok(p.outside(), 'one press leaves after the pages were closed by their own buttons');
});
