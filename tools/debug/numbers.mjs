export const rank = (list, p) => { const a = list.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN; };
export const ms = (x) => (Number.isFinite(x) ? x.toFixed(2) : '?');
export const spread = (list, all) => `${ms(rank(list, 0.5))} (p95 ${ms(rank(list, 0.95))}${all ? `, p99 ${ms(rank(list, 0.99))}, worst ${ms(rank(list, 1))}` : ''})`;
export const costs = (c, all) => `${c.drawn.join('x')}: graphics card ${spread(c.gpu, all)} ms, processor ${spread(c.cpu, all)} ms${all ? `, of it battle ${spread(c.sim, all)}` : ''}; ${c.draws} draws, ${(c.triangles / 1e6).toFixed(2)} M triangles, ${c.gpu.length} frames${c.programs > 0 ? `, ${c.programs} shaders built` : ''}${c.without ? `; without it ${spread(c.without.gpu)} and ${spread(c.without.cpu)}` : ''}`;
const change = (now, old, digits) => { if (old === undefined) return ''; const d = now - old; return Math.abs(d) < 0.5 / 10 ** digits ? '=' : `${d > 0 ? '+' : ''}${d.toFixed(digits)}`; };
/** Largest first; beside an older build also what came, went or changed. */
export function ownersText(now, old, n = 10) {
  const table = (list, before, keys) => {
    const most = Object.fromEntries(keys.map(([k]) => [k, list.reduce((s, r) => s + r[k], 0) || 1])), size = (r) => Math.max(...keys.flatMap(([k]) => (k === 'meshes' ? [] : [r[k] / most[k], (was.get(r.name)?.[k] ?? 0) / most[k]])));
    const was = new Map((before ?? []).map((r) => [r.name, r])), gone = (before ?? []).filter((r) => !list.some((x) => x.name === r.name)).map((r) => ({ ...r, ...Object.fromEntries(keys.map(([k]) => [k, 0])) }));
    return [...list, ...gone].sort((a, b) => size(b) - size(a)).slice(0, n)
      .map((r) => `         ${r.name.slice(0, 34).padEnd(35)}${keys.map(([k, what, digits, scale = 1]) => `${(r[k] / scale).toFixed(digits).padStart(8)} ${what}${before ? change(r[k] / scale, (was.get(r.name)?.[k] ?? 0) / scale, digits).padStart(8) : ''}`).join('')}`);
  };
  const sum = (list, k) => list.reduce((s, r) => s + r[k], 0), all = (o) => ({ name: 'all', meshes: sum(o.owners, 'meshes'), triangles: sum(o.owners, 'triangles'), mb: sum(o.owners, 'mb') });
  const shape = [['triangles', 'M triangles', 2, 1e6], ['meshes', 'meshes', 0], ['mb', 'MB', 1]], total = (o) => ({ name: 'all pictures', mb: sum(o.pictures, 'mb') });
  return ['shapes, largest first', ...table([all(now)], old && [all(old)], shape), ...table(now.owners, old?.owners, shape), '       pictures on the card', ...table([total(now)], old && [total(old)], [['mb', 'MB', 1]]), ...table(now.pictures, old?.pictures, [['mb', 'MB', 1]])].join('\n');
}
export const joined = (list) => list.reduce((a, c) => ({ ...c, gpu: [...a.gpu, ...c.gpu], cpu: [...a.cpu, ...c.cpu], sim: [...a.sim, ...c.sim], programs: a.programs + c.programs }));
