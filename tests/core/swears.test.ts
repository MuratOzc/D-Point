import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { hideSwears } from '../../src/core/swears.ts';

const lines = (s: string) => s.trim().split(/\s*[\n;]\s*/);
const HARMLESS = lines(`
  class; Scunthorpe; assault; assassin; assist me; Passau; bass; glasses; as soon as possible; pass me a shell; Dickens; Dickinson; cockpit; cocktail; peacock; Hancock; cumulus; document; cucumber
  therapist; grape; scrape; title; Titanic; Essex; analysis; shiitake; shift; push it; miss hit; class. hit him; Matsushita; Yoshitaka; Niger; Nigeria; niggardly; sniggered; night watch; saltwater; nightwatch
  Pakistan; spice; suspicious; Wankel engine; retardant; arsenal; parsec; piston; Mississippi; Montenegro; pussycat; picnic; epic; pic; I got it; got him; Amina; amina said yes; amino; gothic; Fukushima
  sikke; sikkeler; amir; amiral; malzeme; mal; sık sık; sıktı; sıktım; sıkıştım; sikistim; sıkıntı; sikinti yok; çok sıkıldım; SIK SIK; klasik; klasiktir; şıktır; fiziksel; musiki; şikayet; sikayet
  götür; götürdüm; beni götürün; gotik; amca; amaç; amin; ambar; Kamil; tamam; ararak; arayarak buldum; oynayarak; yaralı; yaramaz; yarasa; boksör; boks; bokser; ocak; koç; peçete; picasso; taşıyarak
  tasarım; tasarruf; ananas; ibn Battuta; kahve; kaldırım; orman; sokak; dolmuş; basık; açık; sicak; sıcak; sıçan; pistte
  Mk 82 bombs; 4 Mk 2; A55; M4A3E8 Sherman; T-34-85; IS-2 1944; F.A.B. 500; A B D; a s d f; 455 m; 88 mm; P-51D-30; S-3-K; 20 mm; o ne; Al-Qa'im; Commander 2; Attack the D point!; Birch's battle
`);
const BAD = lines(`
  fuck; FUCK YOU; fucking; motherfucker; fuuuuck; f.u.c.k; f u c k; f-u-c-k; fu.ck; f*ck; fvck; fück; shit; sh1t; shiiit; sh!t; bullshit; bitch; b1tch; biiitch; b!tches; ass; a$$; asshole; assh0le; dumbass
  cunt; nigger; n1gger; nigga; faggot; dick; d1ck; dickhead; cock; cocksucker; whore; slut; bastard; wanker; pussy; retard; twat; BigDick; xXfuckXx; fuck_you; stfu noob; kys
  amk; AMK; a.m.k; a m k; amq; aq; amkkk; @mk; siktir; s1kt1r; SİKTİR; SIKTIR git; siktirrr; s.iktir; hassiktir; sik; s.i.k; s1k; siq; sikerim; sikeyim; s2k; siktim; siktiğimin; sikiş
  orospu; 0rospu; orospu çocuğu; o r o s p u; orosbu; oç; piç; piçler; PİÇ; göt; götveren; gotveren; gotunu; götünü; yarrak; yarak; yarrağım; yarra.k; amcık; amcik; amına koyayım; amina koyim; aminakoyim; amınakoyim; AMINA KOYAYIM
  ibne; pezevenk; p3zevenk; kahpe; gavat; puşt; yavşak; yavsak; taşak; tassak; kancık; şerefsiz; bok; sürtük; KingAmk
`);

test('harmless words stay as they are', () => {
  assert.ok(HARMLESS.length >= 40);
  assert.deepEqual(HARMLESS.filter((s) => hideSwears(s) !== s).map((s) => `${s} -> ${hideSwears(s)}`), []);
});
test('swear words are covered with stars, whatever they are dressed up as', () => {
  assert.ok(BAD.length >= 40);
  assert.deepEqual(BAD.filter((s) => hideSwears(s) === s), []);
  for (const [text, want] of [['go fuck yourself', 'go **** yourself'], ['Motherfucker 7', 'Mother****er 7'], ['f.u.c.k this', '******* this'], ['sen bir orospu çocuğusun', 'sen bir ****** çocuğusun'], ['👍 siktir 👍', '👍 ****** 👍'], ['f u c k', '* * * *']]) assert.equal(hideSwears(text!), want);
});
test('what the game itself writes is never covered', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
  const words = new Set(files('src').filter((f) => !f.endsWith('swears.ts')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'((?:[^'\\\n]|\\.)+)'|`([^`]+)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3]!)));
  const text = [...words].filter((s) => s.length < 300 && !/[{};=]|^[\w+/]{60,}$/.test(s));
  assert.ok(text.length > 5000, `${text.length}`);
  assert.deepEqual(text.filter((s) => hideSwears(s) !== s).map((s) => s.slice(0, 80)), []);
});
test('a new line of chat costs next to nothing', () => {
  const t = performance.now();
  for (let i = 0; i < 2000; i++) hideSwears(`Attack the D point, I come from the left with ${i} rounds left`);
  const each = (performance.now() - t) / 2000;
  assert.ok(each < 0.25, `${each.toFixed(3)} ms`);
});
