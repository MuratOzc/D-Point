import { en, type Words } from './en/index.ts';
import { fill, translate } from './speech.ts';
import { tr } from './tr/index.ts';
import { zh } from './zh/index.ts';

export const LANGS = ['en', 'zh', 'tr'] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_NAMES: Record<Lang, string> = { en: 'English', zh: '简体中文', tr: 'Türkçe' };
const HTML_LANG: Record<Lang, string> = { en: 'en', zh: 'zh-CN', tr: 'tr' };

export type DeepPartial<T> = T extends (...a: never[]) => unknown ? T : T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Merges a partial language pack onto the English base so missing entries fall back to English. */
export function merge<T>(base: T, patch?: DeepPartial<T>): T {
  if (!patch || !isRecord(base) || !isRecord(patch)) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    out[key] = isRecord(value) && isRecord(base[key]) ? merge(base[key], value as never) : value;
  }
  return out as T;
}

const PACKS: Record<Lang, Words> = { en, zh: merge<Words>(en, zh), tr: merge<Words>(en, tr) };

export function detectLang(): Lang {
  // Node 22 defines global navigator using the OS locale; tests expect English unless explicitly set.
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'en';
  for (const raw of navigator.languages ?? [navigator.language]) {
    if (typeof raw !== 'string') continue;
    const code = raw.toLowerCase();
    if (code.startsWith('zh')) return 'zh';
    if (code.startsWith('tr')) return 'tr';
    if (code.startsWith('en')) return 'en';
  }
  return 'en';
}

let current: Lang = detectLang();

export const lang = (): Lang => current;
export const t = (): Words => PACKS[current];
const MOST_KEPT = 800;
function kept(look: (english: string) => string): { (english: string): string; forget(): void } {
  const known = new Map<string, string>();
  const get = (english: string): string => {
    if (current === 'en') return english;
    let text = known.get(english);
    if (text === undefined) {
      if (known.size >= MOST_KEPT) known.clear();
      known.set(english, text = look(english));
    }
    return text;
  };
  return Object.assign(get, { forget: () => { known.clear(); } });
}
/** The word for a name from the game's data, such as a paint, a key or a part. */
export const named = kept((english) => translate(english, t().names, undefined, lower));
/** The words for a sentence that the game or the server wrote in English. */
export const told = kept((english) => translate(english, t().news, named));
const keys = new WeakMap<TemplateStringsArray, string>();
/** Tags an English sentence where it is written: phrase`Wind ${m} m`. */
export function phrase(parts: TemplateStringsArray, ...slots: (string | number)[]): string {
  let key = keys.get(parts);
  if (key === undefined) keys.set(parts, key = parts.reduce((all, s, i) => `${all}{${i - 1}}${s}`));
  return fill(t().phrases[key] ?? key, slots);
}
/** Turkish has its own small letters for I and İ. */
export const small = (text: string): string => text.toLocaleLowerCase(HTML_LANG[current]);
export const capitals = (text: string): string => text.toLocaleUpperCase(HTML_LANG[current]);
export const smallFirst = (text: string): string => small(text.charAt(0)) + text.slice(1);
/** A name inside a sentence: small, unless it is a designation such as KwK 36 or T-5. */
export const lower = (text: string): string => ((current === 'en' ? /^[A-Z][a-z]/ : /^\p{Lu}\p{Ll}+(?![\p{L}\d-])/u).test(text) ? smallFirst(text) : text);

export function setLang(next: Lang): void {
  current = LANGS.includes(next) ? next : 'en';
  named.forget();
  told.forget();
  if (typeof document !== 'undefined' && document.documentElement) document.documentElement.lang = HTML_LANG[current];
}

export type { Words };
