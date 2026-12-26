import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const SRC = join(ROOT, 'src');

/** Every file the making of a map can depend on, without the other maps. */
export function mapFiles(id: string, roots = ['world/make.ts', 'dev/mapStore.ts'], src = SRC): string[] {
  const seen = new Set<string>(), index = join(src, 'world', 'maps', 'index.ts');
  const walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of readFileSync(file, 'utf8').matchAll(/(?:^|[;\n])\s*(?:import|export)\s+(type\s)?[^;'"]*?from\s*'([^']+)'|import\s*'([^']+)'|import\(\s*'([^']+)'\s*\)/g)) {
      const to = m[2] ?? m[3] ?? m[4];
      if (m[1] || (file === index && m[4] && !to.endsWith(`/${id}.ts`))) continue;
      if (to.startsWith('.')) walk(join(dirname(file), to)); else if (!to.startsWith('node:')) seen.add(join(ROOT, 'node_modules', /^(?:@[^/]+\/)?[^/]+/.exec(to)![0], 'package.json'));
    }
  };
  for (const r of roots) walk(join(src, r));
  return [...seen].sort();
}
