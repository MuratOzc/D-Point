import assert from 'node:assert/strict';
import { test } from 'node:test';

const { roster } = await import('../../src/content/index.ts');
const { tipsFor } = await import('../../src/menu/tips/index.ts');
const { MAPS } = await import('../../src/world/maps/list.ts');

test('a loading screen has many different hints and starts with its map', () => {
  for (const { id } of MAPS) for (const era of ['ww2', 'modern'] as const) for (const def of roster(era)) {
    const all = tipsFor(id, era, def, () => 0.5), [first, craft] = all;
    assert.ok(all.length >= 40, `${id} ${def.id}: ${all.length}`);
    assert.equal(new Set(all).size, all.length, `${id} ${def.id} says something twice`);
    assert.ok(first && craft && !/undefined|NaN/.test(all.join()));
  }
});
test('hints fit the era and the kind of vehicle', () => {
  const text = (era: 'ww2' | 'modern', id: string, ride = era) => tipsFor('valley', era, roster(ride).find((d) => d.id === id)!).join('\n');
  assert.match(text('ww2', 'tiger1'), /No lasers here/);
  assert.doesNotMatch(text('ww2', 'tiger1'), /thermal|heat seeker|helicopter/i);
  assert.match(text('modern', 'ah64d'), /helicopter/);
  assert.doesNotMatch(text('modern', 'ah64d'), /Turn your hull/);
  assert.doesNotMatch(text('modern', 'tiger1', 'ww2'), /Tiger/, 'a vehicle of the other era cannot be driven here');
});
test('the hints for six a side do not name the sites of the big maps', () => {
  for (const { id } of MAPS) assert.doesNotMatch(tipsFor(id, 'ww2', roster('ww2')[0]!, () => 0.5, true).join('\n'), /watermill|quarry|oasis,|D the refinery|A is the mine|sawmill|ironworks|Central Station|monastery/i, id);
});
