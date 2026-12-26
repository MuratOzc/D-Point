import assert from 'node:assert/strict';
import { test } from 'node:test';

type Check = (text: string) => string[];
const { messageFaults, titleFaults } = await import(new URL('../../tools/commit-message.mjs', import.meta.url).href) as { messageFaults: Check; titleFaults: Check };
const TRAILER = 'Co-Authored-By: Someone <someone@example.com>';

test('good messages pass', () => {
  for (const m of [
    'feat(world): add the five maps', 'chore: tidy the folders\n', 'feat(net)!: send shots in one packet\n\nBREAKING CHANGE: old pages must reload.',
    `fix(battle): stop tanks sliding on ice\n\nThe wheels kept turning.\n\nCloses #12\n${TRAILER}`, 'feat(content): Tiger gets a new gun', 'ci: GitHub runs the tests', 'feat: T-34 gets smoke',
    `docs: name the credits\n\nhttps://example.com/${'a'.repeat(120)}`, `feat: ${'a'.repeat(66)}`, 'test(view): update the wire test',
    `Revert "${'long '.repeat(20)}"\n\nThis reverts commit 0123456789abcdef0123456789abcdef01234567.`,
  ]) assert.deepEqual(messageFaults(m), [], m);
});

test('each broken rule is named', () => {
  for (const [m, fault] of [
    [`feat: ${'a'.repeat(67)}`, /73 characters/], ['feat: add the maps.', /full stop/], ['feat: Add the maps', /small letter/], ['feat: A new map', /small letter/],
    ['Add the maps', /must read/], ['feat:add the maps', /must read/], ['', /must read/], ['fixup! feat: add the maps', /must read/],
    ['wip: add the maps', /not a type/], ['Feat: add the maps', /not a type/], ['feat(maps): add the maps', /not a scope/], ['feat(): add the maps', /not a scope/],
    ['chore: update stuff', /says nothing/], ['feat: wip', /says nothing/],
    ['feat: add the maps\nand the tanks', /second line/], [`feat: add the maps\n\n${'a'.repeat(101)}`, /Line 3 has 101/], ['feat!: drop old pages\n\nBreaking change: reload', /BREAKING CHANGE/],
    ['fix: stop the sliding', /needs a text/], [`perf(view)!: draw grass faster\n\nCloses #12\n\n${TRAILER}`, /needs a text/],
  ] as const) assert.ok(messageFaults(m).some((f) => fault.test(f)), `${m}: ${messageFaults(m)}`);
});

test('a pull request title follows the first line alone', () => {
  assert.deepEqual(titleFaults('fix(battle): stop tanks sliding on ice'), []);
  assert.equal(titleFaults('Stop tanks sliding').length, 1);
});
