import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Times = Record<string, number>;
interface Result { file: string; ok: boolean; passed: number; s: number; text: string; }

const SELF = fileURLToPath(import.meta.url), ROOT = fileURLToPath(new URL('..', import.meta.url)), LIST = join(ROOT, 'tests', 'times.json'), UNKNOWN_S = 6, HANGS_MS = 600_000;
const SETS = { quick: (f: string) => !f.endsWith('.long.test.ts'), long: (f: string) => f.endsWith('.long.test.ts'), all: () => true };
const USAGE = `usage: node tools/test.ts quick|long|all [--part 1/4] [--at-once 3] [words in the path]
       gh run view <id> --log | node tools/test.ts learn      renews tests/times.json, the seconds each file takes`;

export const testFiles = (set: keyof typeof SETS): string[] => readdirSync(join(ROOT, 'tests'), { recursive: true, encoding: 'utf8' }).map((f) => `tests/${f.replaceAll('\\', '/')}`).filter((f) => f.endsWith('.test.ts') && SETS[set](f)).sort();

export function share(files: readonly string[], times: Times, parts: number, busy: readonly number[] = []): string[][] {
  const cost = (f: string) => times[f] ?? UNKNOWN_S, lists = Array.from({ length: parts }, (_, i) => ({ files: [] as string[], s: busy[i] ?? 0 }));
  for (const f of [...files].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1))) {
    const least = lists.reduce((a, b) => (b.s < a.s ? b : a));
    least.files.push(f);
    least.s += cost(f);
  }
  return lists.map((l) => l.files);
}

export function learn(log: string, known: readonly string[]): Times {
  const seen = new Map<string, number[]>();
  for (const [, s, f] of log.matchAll(/took +([\d.]+) s (tests\/\S+\.test\.ts)/g)) if (known.includes(f)) seen.set(f, [...(seen.get(f) ?? []), Number(s)]);
  return Object.fromEntries([...seen].map(([f, all]) => [f, Math.round((10 * all.reduce((a, b) => a + b)) / all.length) / 10]));
}

export function reaches(file: string, helper: string, seen = new Set<string>()): boolean {
  if (seen.has(file)) return false;
  seen.add(file);
  return [...readFileSync(join(ROOT, file), 'utf8').matchAll(/^(?:import|export)\s+(?!type\s)[^;'"]*'(\.[^']+\.ts)'/gm)].some(([, to]) => {
    const next = join(dirname(file), to).replaceAll('\\', '/');
    return next === helper || (next.startsWith('tests/') && reaches(next, helper, seen));
  });
}

async function buildOnce(files: readonly string[]) {
  const users = (helper: string) => files.filter((f) => reaches(f, `tests/helpers/${helper}.ts`)).length;
  if (users('maps') > 1) (await import('./made-maps.ts')).madeMaps();
  if (users('made-vehicles')) (await import('./made-vehicles.ts')).madeVehicles();
}

function run(file: string): Promise<Result> {
  return new Promise((done) => {
    const from = performance.now(), kid = spawn(process.execPath, ['--test-reporter=spec', file], { cwd: ROOT, windowsHide: true, timeout: HANGS_MS, stdio: ['ignore', 'pipe', 'pipe'] }), out: Buffer[] = [];
    for (const s of [kid.stdout, kid.stderr]) s.on('data', (d: Buffer) => { out.push(d); });
    kid.on('close', (code) => {
      const text = Buffer.concat(out).toString('utf8').replace(/\x1b\[\d+m/g, ''), count = (what: string) => Number(new RegExp(`^\\S+ ${what} (\\d+)$`, 'm').exec(text)?.[1] ?? 0);
      done({ file, ok: code === 0 && count('tests') > 0, passed: count('pass'), s: (performance.now() - from) / 1000, text });
    });
  });
}

async function runAll(files: string[], width: number) {
  const all = files.length, failed: string[] = [], from = performance.now();
  let tests = 0;
  await Promise.all(Array.from({ length: Math.min(width, all) }, async () => {
    for (let f = files.shift(); f; f = files.shift()) {
      const r = await run(f);
      tests += r.passed;
      if (!r.ok) { failed.push(f); console.log(`\n${r.text.trimEnd()}\n`); }
      console.log(`${r.ok ? 'passed' : 'FAILED'} ${String(r.passed).padStart(3)}, took ${r.s.toFixed(1).padStart(5)} s ${f}`);
    }
  }));
  console.log(`\n${tests} tests passed, ${all - failed.length} of ${all} files, ${((performance.now() - from) / 1000).toFixed(0)} s`);
  for (const f of failed) console.log(`FAILED ${f}`);
  return all > 0 && !failed.length;
}

if (process.argv[1] === SELF) {
  const words: string[] = [], option: Record<string, string> = {}, args = process.argv.slice(2), { build, ...times } = JSON.parse(readFileSync(LIST, 'utf8')) as Times;
  for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) option[args[i].slice(2)] = args[++i] ?? ''; else words.push(args[i]);
  const [set, ...only] = words, [part, parts] = (option.part ?? '1/1').split('/').map(Number), width = Number(option['at-once'] ?? Math.max(1, availableParallelism() - 1));
  if (set === 'learn') {
    const known = testFiles('all'), all = { ...times, ...learn(readFileSync(0, 'utf8'), known) };
    writeFileSync(LIST, `${JSON.stringify({ build, ...Object.fromEntries(Object.entries(all).filter(([f]) => known.includes(f)).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 2)}\n`);
  } else if (!(set in SETS) || !(part >= 1 && part <= parts) || !(width >= 1)) {
    console.error(USAGE);
    process.exitCode = 2;
  } else {
    const files = share(testFiles(set as 'quick').filter((f) => only.every((w) => f.includes(w))), times, parts, set === 'quick' && parts > 1 ? [build] : []);
    await buildOnce(files[part - 1]);
    if (!await runAll(files[part - 1], width)) process.exitCode = 1;
  }
}
