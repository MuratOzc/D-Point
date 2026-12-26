const AS: Record<string, string> = { a: 'a4@*', b: 'b8', e: 'e3€*', g: 'g9', i: 'i1!|*', I: 'iı1!|*', k: 'kq', l: 'l1|', o: 'o0*', s: 's5$', t: 't7+', u: 'uv*' };
const GAP = "._\\-,'’~/\\\\";
const list = (s: string) => s.trim().split(/\s+/);

const INSIDE = list('fuck fcuk phuck bitch biatch whore asshole arsehole bullshit cocksuck blowjob handjob orospu oruspu orosbu');
const START = list(`shit/ake horseshit dipshit holyshit cunt nigger nigga/rd faggot slut bastard dickhead dickface jizz dildo
  yarak yarag dalyarak pezevenk kahpe kaltak surtuk fahise amcik amcig aminako aminasok gotveren gotlek gotoglan ibne gavat yavsak tasak tassak dassak
  kancik serefsiz pickurusu sicayim sicti sictim`);
const WHOLE = list(`ass asses arse dumbass jackass dick dicks cock cocks cum cums cumming cumshot fag fags fck fcking fuk fuks fuking twat twats tits titty titties prick pricks
  pussy pussies piss pissed pissing wank wanker wankers wanking bollocks rape raped raping rapist retard retards retarded spic spics kike kikes gook gooks paki pakis nig nigs
  penis vagina boobs shyt btch stfu gtfo kys amk aq s2k s2m bok boktan pust pustlar gotune gotunu gotumu`);
const TURKISH_START = list('sIktIr hasIktIr sIker sIkey sikiş sikicem sikecem sikecek sikko piç amın puşt');
const TURKISH_WHOLE = list('sik siki sikim sikimi sikime sikler sikik sikti siktim siktin siktik siktiğim siktiğimin siktigim siktigimin sikmek siken oç oçlar göt göte götü götün götüm götler götüne götünü götümü');

const letter = (c: string): string => `[${(AS[c] ?? c).replace(/[|$+*]/g, '\\$&')}]`;
const runs = (word: string) => (word.match(/(.)\1*/gu) ?? []).map((r) => letter(r[0]) + (r.length > 1 ? `{${r.length},}` : '+'));
function pattern(word: string, whole: boolean) {
  const [w = '', not] = word.split('/'), end = whole ? '(?!\\p{L})' : not ? `(?!${not})` : '', forms = [runs(w).join(''), [...w].map(letter).join(`[\\s*${GAP}]{1,3}`)];
  if (w.length > 3) forms.push(runs(w).join(`[${GAP}]?`));
  return `(?:${forms.join('|')})${end}`;
}
const BEGIN = '(?<!\\p{L})';
const any = (words: string[], whole = false) => words.map((w) => pattern(w, whole)).join('|');
const PLAIN = new RegExp(`${INSIDE.map((w) => runs(w).join('')).join('|')}|${BEGIN}(?:${any(INSIDE)}|${any(START)}|${any(WHOLE, true)}|${runs('amina').join('')}\\s+ko[yd]\\p{L}*)`, 'gu');
const TURKISH = new RegExp(`${BEGIN}(?:${any(TURKISH_START)}|${any(TURKISH_WHOLE, true)})`, 'gu');

const bare = (c: string) => (c === 'ı' ? 'i' : c.normalize('NFD')[0]);
/** One character for each of the text, so that places found here are places there. */
function mask(signs: string[], stars: Set<number>, breaks: boolean): void {
  const at: number[] = [], low: string[] = [], caps = new Set<number>();
  for (const m of signs.map((c) => (c.length > 1 ? ' ' : c)).join('').matchAll(/\p{Lu}{2,}(?!\p{Ll})/gu)) for (let i = 0; i < m[0].length; i++) caps.add(m.index + i);
  signs.forEach((c, i) => {
    if (breaks && i && /\p{Lu}/u.test(c) && /\p{Ll}/u.test(signs[i - 1])) { low.push('\u0001'); at.push(-1); }
    low.push(c.length > 1 ? '\u0001' : c === 'I' && caps.has(i) ? 'ı' : c.toLowerCase()[0]!);
    at.push(i);
  });
  for (const [rule, text] of [[PLAIN, low.map(bare).join('')], [TURKISH, low.join('')]] as const) {
    for (const m of text.matchAll(rule)) if (/\p{L}.*[\p{L}$@!]/u.test(m[0])) for (let i = 0; i < m[0].length; i++) if (/\S/.test(m[0][i]!)) stars.add(at[m.index + i]!);
  }
}
function covered(text: string): string {
  if (!/\p{L}/u.test(text)) return text;
  const signs = [...text.normalize('NFC')], stars = new Set<number>();
  mask(signs, stars, false);
  mask(signs, stars, true);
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
