/** The sounds made with recordings of sonniss.com may not be public. They lie in the private repository D-Point-sounds next to this one, or in the folder DPOINT_SOUNDS.
 *  node tools/sounds.ts copies them into the game, node tools/sounds.ts save brings newly rendered ones back. */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANIFEST } from '../src/content/sounds/manifest.ts';

const SELF = fileURLToPath(import.meta.url), ROOT = dirname(dirname(SELF)), GAME = join(ROOT, 'public', 'assets', 'audio');
const names = [...readFileSync(join(ROOT, '.gitignore'), 'utf8').matchAll(/^public\/assets\/audio\/(\w+)_\[0-9\]\.ogg\r?$/gm)].map(([, n]) => n as keyof typeof MANIFEST);
export const PRIVATE: readonly string[] = names.flatMap((n) => MANIFEST[n].map((_, i) => `${n}_${i + 1}.ogg`));

if (process.argv[1] === SELF) {
  const main = () => dirname(execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' }).trim());
  const kept = process.env.DPOINT_SOUNDS ?? join(main(), '..', 'D-Point-sounds'), [from, to] = process.argv[2] === 'save' ? [GAME, kept] : [kept, GAME];
  const missing = PRIVATE.filter((f) => !existsSync(join(from, f)));
  if (missing.length) {
    console.error(`${missing.length} of ${PRIVATE.length} sounds are missing in ${from}, for example ${missing[0]}`);
    process.exitCode = 1;
  } else {
    for (const f of PRIVATE) copyFileSync(join(from, f), join(to, f));
    console.log(`${PRIVATE.length} sounds copied to ${to}`);
  }
}
