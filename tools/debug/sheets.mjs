/** `each paint=night,sand q=low|high` turns the orders after it into one round per choice, up to `sheet` or `done`. */
export function rounds(line) {
  const all = line.split(/\s+/).slice(1).map((w) => w.split(/=(.*)/s)), odd = all.find(([k, v]) => !/^\w+$/.test(k) || !v);
  if (!all.length || odd) throw new Error('each <name>=<choice>,<choice>,... [<name>=...]      (choices with a comma in them: put | between them)');
  return all.reduce((made, [k, v]) => made.flatMap((r) => v.split(v.includes('|') ? '|' : ',').filter(Boolean).map((x) => ({ ...r, [k]: x }))), [{}]);
}
export const filled = (line, choice) => line.replace(/\{(\w+)\}/g, (m, k) => choice[k] ?? m);
/** The orders of a call one by one; what stands between `each` and `sheet` or `done` once for every choice. */
export function unroll(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    if (!/^each\b/.test(list[i])) { out.push({ line: list[i], name: null }); continue; }
    const choices = rounds(list[i]), rest = list.slice(i + 1), found = rest.findIndex((l) => /^(sheet|done)\b/.test(l)), n = found < 0 ? rest.length : found, part = rest.slice(0, n);
    if (part.some((l) => /^each\b/.test(l))) throw new Error('an each inside an each: give one each several names');
    const unknown = part.filter((l) => !l.startsWith('eval')).flatMap((l) => [...l.matchAll(/\{(\w+)\}/g)].map((m) => m[1])).find((k) => !(k in choices[0]));
    if (unknown) throw new Error(`{${unknown}} has no choices in "${list[i]}"`);
    for (const [k, c] of choices.entries()) for (const [j, l] of part.entries()) out.push({ line: filled(l, c), name: Object.values(c).join(' '), ...(!k && !j && { first: true }) });
    if (rest[n]?.startsWith('sheet')) out.push({ line: rest[n], name: null });
    i += n + (found < 0 ? 0 : 1);
  }
  return out;
}
export function partsOf(text) {
  const p = text.split(',').map((x) => /^(\d+(?:\.\d+)?)(%?)$/.exec(x));
  if (p.length !== 4 || p.some((m) => !m)) throw new Error(`crop=${text}: it is x,y,width,height in pixels or percent`);
  return p.map((m) => [Number(m[1]), !!m[2]]);
}
/** x,y,width,height in pixels or percent of a picture. */
export function cropOf(text, width, height) {
  const [x, y, w, h] = partsOf(text).map(([n, percent], i) => Math.round(n * (percent ? (i % 2 ? height : width) / 100 : 1)));
  if (w < 1 || h < 1 || x + w > width || y + h > height) throw new Error(`crop=${text} leaves the picture of ${width}x${height}`);
  return { x, y, width: w, height: h };
}
/** Columns for a number of pictures so that the sheet is about as wide as a screen. */
export const columns = (n, asked) => Math.min(n, asked ? Number(asked) : n <= 3 ? n : n === 4 ? 2 : n <= 9 ? 3 : 4);
