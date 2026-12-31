import { EN_INSIDE, EN_PHRASES, EN_SAFE, EN_START, EN_WHOLE } from './swears/en.ts';
import { TR_INSIDE, TR_NATIVE_START, TR_NATIVE_WHOLE, TR_PHRASES, TR_SAFE, TR_START, TR_WHOLE } from './swears/tr.ts';
import { ZH_CJK, ZH_PINYIN_INSIDE, ZH_PINYIN_WHOLE } from './swears/zh.ts';

const Mode = { Inside: 1, Start: 2, Whole: 3, Phrase: 4 } as const;
type Mode = (typeof Mode)[keyof typeof Mode];
interface Rule { mode: Mode; len: number; hasDigit: boolean; not?: string[]; }
interface Node { next: Record<string, Node>; rules?: Rule[]; keys?: string[]; }
interface Token {
  ch: string;
  alts: readonly string[];
  src: number;
  letter: boolean;
  digit: boolean;
  sym: boolean;
  gap: boolean;
  space: boolean;
  wild: boolean;
  wordStart: boolean;
  wordEnd: boolean;
  alnumStart: boolean;
  alnumEnd: boolean;
  aloneDigit: boolean;
}

const HOMO: Record<string, string> = {
  а: 'a', в: 'b', с: 'c', е: 'e', ё: 'e', н: 'h', і: 'i', ї: 'i', ј: 'j', к: 'k', м: 'm', о: 'o', р: 'p', ѕ: 's', т: 't', у: 'y', х: 'x', ӏ: 'i', ԁ: 'd', ɡ: 'g', ԛ: 'q', ԝ: 'w',
  α: 'a', β: 'b', ε: 'e', η: 'n', ι: 'i', κ: 'k', μ: 'u', ν: 'v', ο: 'o', ρ: 'p', ς: 's', σ: 's', τ: 't', υ: 'u', χ: 'x', ω: 'w', ϲ: 'c',
  ł: 'l', ø: 'o', ð: 'd', þ: 'p', ß: 's', đ: 'd', ħ: 'h',
};
const LATIN_ALTS: Record<string, readonly string[]> = {
  '0': ['0', 'o'], '1': ['1', 'i', 'l'], '2': ['2'], '3': ['3', 'e'], '4': ['4', 'a'], '5': ['5', 's'], '6': ['6'], '7': ['7', 't'], '8': ['8', 'b'], '9': ['9', 'g'],
  '@': ['a'], '!': ['i'], '¡': ['i'], '|': ['i', 'l'], '$': ['s'], '+': ['t'], '€': ['e'], '£': ['e'], '¢': ['c'], '¥': ['y'],
  q: ['q', 'k'], v: ['v', 'u'], '#': ['a', 'e', 'i', 'o', 'u', 'h'],
};
const TR_ALTS: Record<string, readonly string[]> = {
  ...LATIN_ALTS,
  '0': ['0', 'o', 'ö'], '1': ['1', 'i', 'ı', 'l'], '5': ['5', 's', 'ş'], '!': ['i', 'ı'], '|': ['i', 'ı', 'l'], '$': ['s', 'ş'], '¢': ['c', 'ç'],
  '#': ['a', 'e', 'i', 'ı', 'o', 'ö', 'u', 'ü'],
};
const TR_CHARS = new Set('çğıiöşü');
const GAP_CHARS = new Set("._-,'’~/\\:|;=+#");
const INVISIBLE = /[\p{Cf}\p{Mn}\u00AD\u034F\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF]/u;
const HAN = /\p{Script=Han}/u;
const LETTER = /\p{L}/u;
const UPPER = /\p{Lu}/u;
const LOWER = /\p{Ll}/u;
const DIGIT = /^[0-9]$/;
const SYM = /^[$@!]$/;

const makeNode = (): Node => ({ next: Object.create(null) as Record<string, Node> });

function insert(root: Node, raw: string, mode: Mode, expandTrI: boolean): void {
  const [word = '', ...nots] = raw.split('/');
  if (!word) return;
  const len = word.replace(/\s+/g, '').length, hasDigit = /\d/.test(word);
  const rule: Rule = nots.length ? { mode, len, hasDigit, not: nots } : { mode, len, hasDigit };
  const chars = [...word];
  const walk = (node: Node, i: number): void => {
    if (i === chars.length) {
      (node.rules ??= []).push(rule);
      return;
    }
    const c = chars[i]!;
    const steps = expandTrI && c === 'I' ? ['i', 'ı'] : [c];
    for (const s of steps) {
      let child = node.next[s];
      if (!child) {
        child = makeNode();
        node.next[s] = child;
        (node.keys ??= []).push(s);
      }
      walk(child, i + 1);
    }
  };
  walk(root, 0);
}

const LATIN_TRIE = makeNode();
for (const w of [...EN_INSIDE, ...TR_INSIDE, ...ZH_PINYIN_INSIDE]) insert(LATIN_TRIE, w, Mode.Inside, false);
for (const w of [...EN_START, ...TR_START]) insert(LATIN_TRIE, w, Mode.Start, false);
for (const w of [...EN_WHOLE, ...TR_WHOLE, ...ZH_PINYIN_WHOLE]) insert(LATIN_TRIE, w, Mode.Whole, false);
for (const p of [...EN_PHRASES, ...TR_PHRASES]) insert(LATIN_TRIE, p, Mode.Phrase, false);

const TR_TRIE = makeNode();
for (const w of TR_NATIVE_START) insert(TR_TRIE, w, Mode.Start, true);
for (const w of TR_NATIVE_WHOLE) insert(TR_TRIE, w, Mode.Whole, true);

const CJK_TRIE = makeNode();
for (const w of ZH_CJK) insert(CJK_TRIE, w.toLowerCase(), Mode.Inside, false);

const SAFE_LATIN = [...EN_SAFE, ...TR_SAFE.map((w) => w.normalize('NFD').replace(/\p{Mn}/gu, '').replaceAll('ı', 'i'))];
const SAFE_TR = TR_SAFE;

function foldChar(c: string, turkish: boolean, inCaps: boolean): string {
  if (c === 'İ') return 'i';
  if (c === 'I') return turkish && inCaps ? 'ı' : 'i';
  const low = c.toLowerCase();
  if (turkish && TR_CHARS.has(low)) return low;
  if (HOMO[low]) return HOMO[low]!;
  if (low.charCodeAt(0) > 0x7f && !HAN.test(low)) {
    const k = low.normalize('NFKD').replace(/\p{Mn}/gu, '');
    if (k) return HOMO[k] ?? k.replaceAll('ı', turkish ? 'ı' : 'i');
  }
  return low === 'ı' && !turkish ? 'i' : low;
}

function tokenize(signs: string[], caps: Set<number>, turkish: boolean): Token[] {
  const altsMap = turkish ? TR_ALTS : LATIN_ALTS;
  const out: Token[] = [];
  for (let i = 0; i < signs.length; i++) {
    const raw = signs[i]!;
    if (INVISIBLE.test(raw)) continue;
    const isUpper = UPPER.test(raw), isLower = LOWER.test(raw);
    const isLetter = LETTER.test(raw);
    const folded = foldChar(raw, turkish, caps.has(i));
    for (const ch of folded) {
      const digit = DIGIT.test(ch);
      const sym = SYM.test(ch);
      const space = /\s/.test(ch);
      const wild = ch === '*';
      const gap = !space && !wild && GAP_CHARS.has(ch);
      const alts = altsMap[ch] ?? (isLetter || LETTER.test(ch) ? [ch] : []);
      out.push({
        ch,
        alts,
        src: i,
        letter: isLetter || LETTER.test(ch),
        digit,
        sym,
        gap,
        space,
        wild,
        wordStart: false,
        wordEnd: false,
        alnumStart: false,
        alnumEnd: false,
        aloneDigit: false,
      });
    }
    if (isUpper || isLower) {
      // Tag camelCase boundaries directly so we scan once instead of twice.
      const last = out[out.length - 1]!;
      const prev = out.length > 1 ? out[out.length - 2]! : null;
      if (prev && isUpper && LOWER.test(signs[prev.src]!)) {
        last.wordStart = true;
        prev.wordEnd = true;
      }
    }
  }
  for (let i = 0; i < out.length; i++) {
    const t = out[i]!;
    const prev = i > 0 ? out[i - 1]! : null;
    const next = i + 1 < out.length ? out[i + 1]! : null;
    if (!prev || !prev.letter) t.wordStart = true;
    if (!next || !next.letter) t.wordEnd = true;
    if (!prev || (!prev.letter && !prev.digit)) t.alnumStart = true;
    if (!next || (!next.letter && !next.digit)) t.alnumEnd = true;
    if (t.digit && (!prev || prev.space) && (!next || next.space)) t.aloneDigit = true;
  }
  return out;
}

function enclosingWord(tokens: Token[], pos: number): string {
  let l = pos, r = pos;
  while (l > 0 && tokens[l - 1]!.letter) l--;
  while (r + 1 < tokens.length && tokens[r + 1]!.letter) r++;
  let s = '';
  for (let i = l; i <= r; i++) s += tokens[i]!.ch;
  return s;
}

function suffixAt(tokens: Token[], pos: number, max: number): string {
  let s = '';
  for (let i = pos; i < tokens.length && s.length < max && tokens[i]!.letter; i++) s += tokens[i]!.ch;
  return s;
}

function starSpan(signs: string[], stars: Set<number>, from: number, to: number): void {
  let end = to;
  while (end + 1 < signs.length && /\p{Mn}/u.test(signs[end + 1]!)) end++;
  for (let i = from; i <= end; i++) if (/\S/.test(signs[i]!)) stars.add(i);
}

function scan(tokens: Token[], trie: Node, safe: readonly string[], signs: string[], stars: Set<number>): void {
  const n = tokens.length;

  for (let start = 0; start < n; start++) {
    const first = tokens[start]!;
    if (first.space || first.gap || first.wild || first.ch === '#' || first.aloneDigit || !first.alts.length) continue;
    const atStart = first.wordStart;
    let bestEnd = -1;

    const visit = (
      node: Node,
      pos: number,
      lastCh: string,
      lastMatchedPos: number,
      usedGap: boolean,
      usedSpace: boolean,
      spaceCount: number,
      allSpaced: boolean,
      usedWild: number,
      letters: number,
      syms: number,
      digits: number,
    ): void => {
      if (node.rules && lastMatchedPos >= start) {
        const lastTok = tokens[lastMatchedPos]!;
        const nextPos = lastMatchedPos + 1;
        for (const rule of node.rules) {
          if (rule.mode === Mode.Inside) {
            if ((usedGap || usedSpace) && !atStart) continue;
          } else {
            if (!atStart) continue;
          }
          if (rule.hasDigit && (!first.alnumStart || (rule.mode === Mode.Whole && !lastTok.alnumEnd))) continue;
          if (rule.mode === Mode.Whole && !lastTok.wordEnd) continue;
          if ((usedGap || usedSpace) && rule.mode !== Mode.Phrase && rule.len < 3) continue;
          if (usedSpace && rule.mode !== Mode.Phrase) {
            if (!lastTok.wordEnd) continue;
            if (!allSpaced && (rule.len < 4 || spaceCount > 2)) continue;
          }
          if (usedWild > 0 && (rule.len < 4 || letters < 2)) continue;
          if (letters === 0) continue;
          if (!rule.hasDigit && letters === 1 && syms === 0 && !(rule.len >= 4 && digits >= 2)) continue;
          if (rule.not) {
            const suf = suffixAt(tokens, nextPos, 6);
            if (rule.not.some((ex) => suf.startsWith(ex))) continue;
          }
          if (!usedSpace && !usedGap) {
            const word = enclosingWord(tokens, start);
            if (safe.some((s) => word.startsWith(s))) continue;
          }
          let endPos = lastMatchedPos;
          if (!usedSpace && (rule.mode === Mode.Start || rule.mode === Mode.Phrase || (rule.mode === Mode.Inside && atStart && !usedGap))) {
            while (endPos + 1 < n && tokens[endPos + 1]!.letter && !tokens[endPos + 1]!.wordStart) endPos++;
          }
          if (tokens[endPos]!.src > bestEnd) bestEnd = tokens[endPos]!.src;
        }
      }
      if (pos >= n) return;
      const tok = tokens[pos]!;

      if (node.next[' '] && (tok.space || tok.gap)) {
        let p = pos;
        while (p < n && (tokens[p]!.space || tokens[p]!.gap)) p++;
        if (p < n && !tokens[p]!.aloneDigit) {
          visit(node.next[' ']!, p, ' ', lastMatchedPos, usedGap, usedSpace, spaceCount, false, usedWild, letters, syms, digits);
        }
      }

      if (atStart && node !== trie && (tok.gap || tok.space || tok.wild)) {
        let p = pos, sawSpace = false, sepCount = 0;
        while (p < n && sepCount < 3 && (tokens[p]!.gap || tokens[p]!.space || (tokens[p]!.wild && p + 1 < n && (tokens[p + 1]!.space || tokens[p + 1]!.gap)))) {
          if (tokens[p]!.space) sawSpace = true;
          sepCount++;
          p++;
        }
        if (sepCount > 0 && p < n && !tokens[p]!.aloneDigit) {
          const nextTok = tokens[p]!;
          const nextAllSpaced = allSpaced && (lastMatchedPos === start || usedGap || usedSpace);
          const nextSpaceCount = spaceCount + (sawSpace ? 1 : 0);
          if (nextSpaceCount <= 12) {
            for (const c of nextTok.alts) {
              const child = node.next[c];
              if (child) {
                visit(child, p + 1, c, p, true, usedSpace || sawSpace, nextSpaceCount, nextAllSpaced, usedWild, letters + (nextTok.letter ? 1 : 0), syms + (nextTok.sym ? 1 : 0), digits + (nextTok.digit ? 1 : 0));
              } else if (c === lastCh) {
                visit(node, p + 1, lastCh, p, true, usedSpace || sawSpace, nextSpaceCount, nextAllSpaced, usedWild, letters + (nextTok.letter ? 1 : 0), syms + (nextTok.sym ? 1 : 0), digits + (nextTok.digit ? 1 : 0));
              }
            }
          }
        }
      }

      if (tok.wild && node !== trie && usedWild < 2 && node.keys) {
        for (const c of node.keys) {
          const child = node.next[c];
          if (child) visit(child, pos + 1, c, pos, usedGap, usedSpace, spaceCount, false, usedWild + 1, letters, syms, digits);
        }
        return;
      }

      if (tok.space || (tok.gap && tok.ch !== '#') || tok.wild) return;
      if (tok.aloneDigit && (usedSpace || node === trie)) return;

      const lAdd = tok.letter ? 1 : 0, sAdd = tok.sym ? 1 : 0, dAdd = tok.digit ? 1 : 0;
      for (const c of tok.alts) {
        const child = node.next[c];
        if (child) {
          visit(child, pos + 1, c, pos, usedGap, usedSpace, spaceCount, pos === start, usedWild, letters + lAdd, syms + sAdd, digits + dAdd);
        }
        if (c === lastCh && (!child || (node.keys && node.keys.length > 1))) {
          visit(node, pos + 1, lastCh, pos, usedGap, usedSpace, spaceCount, pos === start, usedWild, letters + lAdd, syms + sAdd, digits + dAdd);
        }
      }
    };

    visit(trie, start, '', -1, false, false, 0, true, 0, 0, 0, 0);
    if (bestEnd >= 0) starSpan(signs, stars, first.src, bestEnd);
  }
}

function scanCjk(signs: string[], stars: Set<number>): void {
  const chars: { ch: string; src: number; sep: boolean }[] = [];
  for (let i = 0; i < signs.length; i++) {
    const raw = signs[i]!;
    if (INVISIBLE.test(raw)) continue;
    const ch = raw.charCodeAt(0) >= 0xff01 && raw.charCodeAt(0) <= 0xff5e
      ? String.fromCharCode(raw.charCodeAt(0) - 0xfee0).toLowerCase()
      : raw.toLowerCase();
    chars.push({ ch, src: i, sep: /\s/.test(ch) || GAP_CHARS.has(ch) || ch === '*' });
  }
  const n = chars.length;
  for (let start = 0; start < n; start++) {
    if (chars[start]!.sep) continue;
    let node = CJK_TRIE.next[chars[start]!.ch];
    if (!node) continue;
    let bestEnd = node.rules ? chars[start]!.src : -1;
    let pos = start + 1;
    while (pos < n) {
      let sep = 0;
      while (pos + sep < n && sep < 2 && chars[pos + sep]!.sep) sep++;
      const nextPos = pos + sep;
      if (nextPos >= n) break;
      const child = node.next[chars[nextPos]!.ch];
      if (!child) break;
      node = child;
      pos = nextPos + 1;
      if (node.rules) {
        const lastCh = chars[nextPos]!.ch;
        const asciiEnd = /^[a-z]$/.test(lastCh);
        if (!asciiEnd || pos >= n || !/^[a-z]$/.test(chars[pos]!.ch)) bestEnd = chars[nextPos]!.src;
      }
    }
    if (bestEnd >= 0) starSpan(signs, stars, chars[start]!.src, bestEnd);
  }
}

function covered(text: string): string {
  if (!LETTER.test(text)) return text;
  const signs = [...text.normalize('NFC')];
  const stars = new Set<number>();
  const caps = new Set<number>();
  const flat = signs.map((c) => (c.length > 1 ? ' ' : c)).join('');
  for (const m of flat.matchAll(/\p{Lu}{2,}(?!\p{Ll})/gu)) {
    for (let i = 0; i < m[0].length; i++) caps.add(m.index + i);
  }
  scan(tokenize(signs, caps, false), LATIN_TRIE, SAFE_LATIN, signs, stars);
  scan(tokenize(signs, caps, true), TR_TRIE, SAFE_TR, signs, stars);
  if (HAN.test(text)) scanCjk(signs, stars);
  return stars.size ? signs.map((c, i) => (stars.has(i) ? '*' : c)).join('') : text;
}

const known = new Map<string, string>(), NUMBER = /(^|\s)[+-]?\d[\d.,:/]*(?=\s|$)/g;
function once(text: string) {
  let out = known.get(text);
  if (out !== undefined) return out;
  if (known.size > 1000) known.clear();
  known.set(text, (out = covered(text)));
  return out;
}
const done = new Map<string, string>();
export function hideSwears(text: string): string {
  let out = done.get(text);
  if (out !== undefined) return out;
  if (done.size > 1000) done.clear();
  const same = text.replace(NUMBER, (_, gap: string) => `${gap}0`);
  done.set(text, (out = once(same) === same ? text : once(text)));
  return out;
}
