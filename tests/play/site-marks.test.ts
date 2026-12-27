import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearOf, rimSpot, type Lanes, type Place } from '../../src/play/hud/sites.ts';

const W = 1920, H = 1080, FOCAL = 900, L: Lanes = { left: 60, right: W - 60, top: 150, bottom: H - 230, sideTop: 260, sideBottom: 600, lowLeft: 620, lowRight: 1300 };
const at = (x: number, y: number, depth: number) => ({ x: W / 2 + (x / Math.abs(depth)) * FOCAL, y: H / 2 + (y / Math.abs(depth)) * FOCAL, depth }) as Parameters<typeof rimSpot>[0];

test('a site right below an aircraft is shown at the lower edge, one behind it at the side', () => {
  assert.equal(rimSpot(at(5, 900, 10), W, H, FOCAL, L).edge, 'bottom');
  assert.equal(rimSpot(at(300, 100, -800), W, H, FOCAL, L).edge, 'right');
  assert.equal(rimSpot(at(-300, 100, -800), W, H, FOCAL, L).edge, 'left');
  assert.equal(rimSpot(at(2000, 100, 800), W, H, FOCAL, L).edge, 'right');
});

test('marks on the same edge never cover each other', () => {
  for (const from of [{ x: L.left, y: 400, edge: 'left' }, { x: 900, y: L.bottom, edge: 'bottom' }] as Place[]) {
    const used: Place[] = [];
    for (let i = 0; i < 4; i++) used.push(clearOf(from, used, 80, L));
    for (const [i, a] of used.entries()) for (const b of used.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 79, `${JSON.stringify(a)} ${JSON.stringify(b)}`);
  }
});
