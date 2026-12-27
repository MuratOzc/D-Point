const TOOL = ['shot', 'strip', 'film', 'sheet', 'cut', 'diff', 'each', 'scene', 'save', 'load', 'reload', 'screen', 'size', 'card', 'lab', 'compare', 'owners', 'online', 'as', 'line', 'rule', 'offline', 'touch', 'pad', 'key', 'type', 'hover', 'press', 'wheel', 'close'];
const MEANT: Record<string, string> = { finish: 'end', results: 'page results', settings: 'page settings', menu: 'page menu', deploy: 'page deploy', sleep: 'wait', settle: 'wait', await: 'eval await ...', return: 'eval return ...', const: 'eval const ...', screenshot: 'shot', picture: 'shot', camera: 'cam', spawn: 'veh', enemy: 'foe', ally: 'friend', move: 'put', teleport: 'put', time: 'hour', destroy: 'kill', shoot: 'fire', crop: 'shot a.png crop=', cutout: 'cut', gif: 'film', video: 'film', log: 'events', where: 'state', quality: 'map ... q=', q: 'map ... q=' };
function steps(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) row = row.reduce<number[]>((next, up, j) => { next.push(j ? Math.min(up + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1])) : i); return next; }, []);
  return row[b.length]!;
}
export function orderLike(word: string, known: readonly string[]): string {
  const w = word.toLowerCase(), all = [...known, ...TOOL], near = MEANT[w] ? [MEANT[w]] : all.filter((x) => w.length > 2 && (x.startsWith(w) || w.startsWith(x))).concat(all.filter((x) => steps(w, x) <= (w.length > 4 ? 2 : 1)));
  return near.length ? `, but ${[...new Set(near)].slice(0, 4).join(', ')}` : '';
}
