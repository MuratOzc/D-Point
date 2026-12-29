/** Sentences keyed by the English one, with {0}, {1} where a name or number goes. */
export type Speech = Readonly<Record<string, string>>;

const SLOT = /\{(\d)\}/;
export const fill = (text: string, slots: readonly (string | number)[]): string => text.split(SLOT).map((s, i) => (i % 2 ? String(slots[Number(s)] ?? '') : s)).join('');

interface Pattern { shape: RegExp; order: number[]; text: string; }
const patterns = new WeakMap<Speech, Pattern[]>();
function patternsOf(speech: Speech): Pattern[] {
  let list = patterns.get(speech);
  if (!list) {
    list = Object.keys(speech).filter((key) => SLOT.test(key)).sort((a, b) => b.indexOf('{') - a.indexOf('{') || b.length - a.length).map((key) => {
      const bits = key.split(SLOT);
      return { shape: new RegExp(`^${bits.map((s, i) => (i % 2 ? '(.+?)' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`), order: bits.filter((_, i) => i % 2).map(Number), text: speech[key]! };
    });
    patterns.set(speech, list);
  }
  return list;
}

const same = (text: string): string => text;
/** The rest of a name after its side stands small in it: Left track, but Track in the table. */
function piece(text: string, speech: Speech, inside: typeof same): string {
  const big = text.charAt(0).toUpperCase() + text.slice(1), at = translate(big, speech, same, inside);
  return at === big ? translate(text, speech, same, inside) : at;
}
/** Finds the words an English text was made from; what stood in their places is looked up in turn, and bent by `inside` unless it comes first. */
export function translate(text: string, speech: Speech, named = same, inside = same): string {
  if (Object.hasOwn(speech, text)) return speech[text]!;
  const name = named(text);
  if (name !== text) return name;
  for (const { shape, order, text: into } of patternsOf(speech)) {
    const m = shape.exec(text);
    if (!m) continue;
    const slots: string[] = [];
    order.forEach((at, i) => { const was = m[i + 1]!, now = inside === same ? translate(was, speech, named) : piece(was, speech, inside); slots[at] = now === was || into.startsWith(`{${at}}`) ? now : inside(now); });
    return fill(into, slots);
  }
  return text;
}
