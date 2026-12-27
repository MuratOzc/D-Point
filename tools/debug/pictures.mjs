import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { differ, grid, trimmed } from './images.mjs';
import { columns, partsOf } from './sheets.mjs';

const ROUND = ['yaw', 'pitch', 'paint', 'decal', 'foliage', 'turret', 'gun', 'gear', 'wreck', 'throttle', 'drive'];

/** Pictures by name or pattern, first in the folder of --out, then as they are given. */
export function filesOf(names, out) {
  return names.flatMap((name) => {
    const tries = [...(isAbsolute(name) ? [] : [join(out, name)]), resolve(name)];
    for (const path of tries) { if (existsSync(path)) return [path]; const many = /[*?]/.test(name) ? globSync(path.replaceAll('\\', '/')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : []; if (many.length) return many; }
    throw new Error(`no picture ${name} in ${out}`);
  });
}
export async function sheetOf(stage, file, names, o) {
  const list = filesOf(names, stage.out), items = list.map((f) => ({ bytes: readFileSync(f), label: basename(f) }));
  writeFileSync(stage.file(file), await grid(stage.sides[0].page, items, columns(list.length, o.cols), /\.png$/i.test(file) ? 'image/png' : 'image/jpeg', { wide: o.wide && Number(o.wide), crop: o.crop && partsOf(o.crop) }));
  return `${stage.file(file)}  (${list.length} pictures)`;
}
export async function diff(stage, [a, b, to]) {
  if (!b) throw new Error('diff <old.png> <new.png> [difference.png]');
  const { share, most, light, png } = await differ(stage.sides[0].page, filesOf([a, b], stage.out).map((f) => readFileSync(f)));
  if (to) writeFileSync(stage.file(to), png);
  return `${(share * 100).toFixed(3)} % of the pixels differ, by ${most} of 255 at most; light ${light.map((x) => x.toFixed(1)).join(' > ')}${to ? `; ${stage.file(to)}` : ''}`;
}
/** A vehicle alone on nothing: a PNG that is clear around it and ends at its edges. */
export async function cut(stage, [id, file], o) {
  if (!id || !/\.png$/i.test(file ?? '')) throw new Error(`cut <vehicle> <file.png> [wide=1600 ${ROUND.map((k) => `${k}=`).join(' ')}]`);
  const odd = Object.keys(o).find((k) => k !== 'wide' && !ROUND.includes(k));
  if (odd) throw new Error(`cut knows no "${odd}=", only wide ${ROUND.join(' ')}`);
  const wide = Number(o.wide ?? 1600);
  if (!(wide >= 16 && wide <= 4000)) throw new Error('wide=16 to 4000 pixels');
  await stage.lab(`lab vehicle id=${id} cut=1 ${ROUND.filter((k) => o[k] !== undefined).map((k) => `${k}=${o[k]}`).join(' ')}`, [2800, 1750]);
  stage.inLab = null;
  const { png, size } = await trimmed(stage.labPage, wide);
  writeFileSync(stage.file(file), png);
  return `${stage.file(file)}  (${size.join('x')}, clear around it)`;
}
