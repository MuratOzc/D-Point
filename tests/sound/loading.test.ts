import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { battleSounds, fileOf, menuSounds } from '../../src/sound/bank.ts';
import type { SoundName } from '../../src/content/sounds/names.ts';
import { PLACE_SOUNDS, STRAYS } from '../../src/sound/beds.ts';
import { MANIFEST } from '../../src/content/sounds/manifest.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { PRIVATE } from '../../tools/sounds.ts';

const DIR = 'public/assets/audio/';
const kb = (names: readonly SoundName[]) => names.reduce((n, k) => n + MANIFEST[k].reduce((m: number, _, i) => m + (statSync(DIR + fileOf(k, i), { throwIfNoEntry: false })?.size ?? 0), 0), 0) / 1024;
const NAMES = Object.keys(MANIFEST) as SoundName[];

test('every public sound of the manifest is on disk, and of the private ones all or none', () => {
  const hidden = new Set(PRIVATE), there = PRIVATE.filter((f) => existsSync(DIR + f));
  assert.ok(hidden.size > 0);
  for (const n of NAMES) for (const f of MANIFEST[n].map((_, i) => fileOf(n, i))) assert.ok(hidden.has(f) || existsSync(DIR + f), f);
  assert.ok(!there.length || there.length === PRIVATE.length, `${there.length} of ${PRIVATE.length} private sounds, run node tools/sounds.ts`);
});
const BATTLE_KB = (35 * 1024) / 3;
test('the menu loads only its own sounds; a battle stays within its share', () => {
  assert.ok(menuSounds().every((n) => n.startsWith('ui_')));
  assert.ok(kb(menuSounds()) < 300, `${kb(menuSounds())} KB`);
  for (const m of MAPS) for (const era of ['ww2', 'modern'] as const) assert.ok(kb(battleSounds(m.id, era)) < BATTLE_KB, `${m.id} ${era} ${kb(battleSounds(m.id, era))} KB`);
});
test('a map loads its own place and era and nothing of the others', () => {
  const coast = new Set(battleSounds('coast', 'ww2'));
  assert.ok(coast.has('amb_surf') && coast.has('prop_v12_low') && coast.has('gun_gsh'));
  assert.ok(!coast.has('amb_blizzard') && !coast.has('jet_dry') && !coast.has('amb_dust'));
  for (const s of STRAYS) for (const m of s.maps) assert.ok(PLACE_SOUNDS[m].includes(s.name), `${m} plays ${s.name}`);
});
