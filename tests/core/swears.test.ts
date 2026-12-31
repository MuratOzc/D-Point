import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { hideSwears } from '../../src/core/swears.ts';

const lines = (s: string) => s.trim().split(/\s*[\n;]\s*/);
const HARMLESS = lines(`
  class; Scunthorpe; assault; assassin; assist me; Passau; bass; glasses; as soon as possible; pass me a shell; Dickens; Dickinson; cockpit; cocktail; peacock; Hancock; cumulus; document; cucumber
  therapist; grape; scrape; title; Titanic; Essex; analysis; analog; shiitake; shift; push it; miss hit; class. hit him; Matsushita; Yoshitaka; Niger; Nigeria; niggardly; sniggered; sniggering; night watch; saltwater; nightwatch
  Pakistan; spice; suspicious; Wankel engine; retardant; arsenal; parsec; piston; Mississippi; Montenegro; pussycat; picnic; epic; pic; I got it; got him; Amina; amina said yes; amino; gothic; Fukushima
  cuckoo; rapier; prickly; Milford; buttress; flange; raccoon; tycoon; cocoon; taint; chav; bloody; motor; scrap; kms; pos; sob; af; tf; fubar; lmao
  sikke; sikkeler; amir; amiral; malzeme; mal; sık sık; sıktı; sıktım; sıkıştım; sikistim; sıkıntı; sikinti yok; çok sıkıldım; SIK SIK; klasik; klasiktir; şıktır; fiziksel; musiki; şikayet; sikayet
  götür; götürdüm; beni götürün; gotik; amca; amaç; amin; ambar; Kamil; tamam; ararak; arayarak buldum; oynayarak; yaralı; yaramaz; yarasa; boksör; boks; bokser; ocak; koç; peçete; picasso; taşıyarak
  tasarım; tasarruf; ananas; ibn Battuta; kahve; kaldırım; orman; sokak; dolmuş; basık; açık; sicak; sıcak; sıçan; sıçradı; sıçramak; pistte; alçak uçuş; top atışı; şarjör boşaldı
  操作坦克; 操纵飞机; 打飞机; 打炮; 草地; 干燥; 干扰; 日本; 日期; 逼近; 滚转; 这几把枪; 司马迁; 老母鸡; 击杀目标; 死亡; 麻痹
  Mk 82 bombs; 4 Mk 2; A55; M4A3E8 Sherman; T-34-85; T-72B3M; IS-2 1944; F.A.B. 500; A B D; a s d f; 455 m; 88 mm; P-51D-30; S-3-K; 20 mm; o ne; Al-Qa'im; Commander 2; Attack the D point!; Birch's battle; J-8; J8; f.q0; A.Q. 2; M.F. 1; S.B. 3
`);
const BAD = lines(`
  fuck; FUCK YOU; fucking; motherfucker; fuuuuck; f.u.c.k; f u c k; f u u c k; fu ck; f-u-c-k; fu.ck; f:u:c:k; f#u#c#k; f*ck; f**k; fvck; fück; fuсk; ｆｕｃｋ; 𝐟𝐮𝐜𝐤; f\u200Buck; f\u0301u\u0301c\u0301k
  shit; sh1t; shiiit; sh!t; 5h17; s**t; sh#t; bullshit; dogshit; batshit; shite; bitch; b1tch; biiitch; b!tches; b**ch; ass; a$$; asshole; assh0le; asshat; asswipe; dumbass
  cunt; dumbcunt; nigger; n1gger; xXniggerXx; sandnigger; nigga; faggot; dick; d1ck; dickhead; bigdick; cock; cocksucker; whore; slut; bastard; wanker; wankstain; pussy; retard; twat; BigDick; xXfuckXx; fuck_you; stfu noob; kys; kill yourself; neck yourself
  chink; wetback; beaner; coon; tranny; shemale; dyke; raghead; towelhead; pajeet; polack; redskin; porch monkey; heil hitler; sieg heil; nazi; hitler; xXhitlerXx; epstein; epsteinhitler; EpsteinHitler; pedophilia; pedophile; pedofili; tecavüz; chomo; lolicon; childporn; nonce; pedo; douchebag; scumbag; bellend; bollocks; cuckold; mofo; omfg; lmfao; wtf; p155; s1ut
  amk; AMK; a.m.k; a m k; a.mk; amq; aq; amkkk; @mk; siktir; s1kt1r; SİKTİR; SIKTIR git; siktirrr; s.iktir; si ktir; hassiktir; siktirgit; sik; s.i.k; s.ik; s1k; siq; sikerim; sikeyim; sikiyorum; sikmek; sikilmiş; s2k; s2cem; sktr; siktim; siktiğimin; sikiş; giberim; ziktir
  orospu; 0rospu; orospu çocuğu; o r o s p u; or ospu; orosbu; oç; oçsun; oçlar; piç; piçler; piçlik; PİÇ; göt; götveren; gotveren; gotunu; götünü; götünden; yarrak; yarak; yarrağım; yarra.k; amcık; amcik; amcıklar; amına koyayım; amina koyim; aminakoyim; amınakoyim; AMINA KOYAYIM; amına sokayım; ananın amı; ebenin amı
  ibne; pezevenk; p3zevenk; pzvnk; kahpe; gavat; kavat; deyyus; kevaşe; şırfıntı; dürzü; puşt; yavşak; yavsak; taşak; taşşak; tassak; kancık; şerefsiz; bok; boklu; sürtük; sıçayım; sıçtım; döl; çük; KingAmk
  傻逼; 傻B; 傻 逼; 傻.逼; 傻\u200B逼; 大傻逼; 沙比; 煞笔; 二逼; 装逼; 菜逼; 操你妈; 操你媽; 操 你 妈; 草泥马; 草泥馬; 卧槽; 臥槽; 我操; 他妈的; 他媽的; 你妈死了; 你媽死了; 你妈逼; 妈卖批; 马勒戈壁; 死全家; 王八蛋; 狗娘养; 婊子; 贱人; 骚逼; 鸡巴; 丢你老母; 屌你老母; 扑街; 冚家铲; 滚蛋; 去死; 脑残; 智障; 弱智; 吃屎; 强奸; 支那; 日本鬼子; 高丽棒子; 黑鬼; 白皮猪
  sb; 2b; nmsl; cnm; wcnm; rnm; tmd; nmd; mmp; caonima; shabi; tamade; dllm; pokgai
`);

test('harmless words stay as they are', () => {
  assert.ok(HARMLESS.length >= 100);
  assert.deepEqual(HARMLESS.filter((s) => hideSwears(s) !== s).map((s) => `${s} -> ${hideSwears(s)}`), []);
});
test('swear words are covered with stars, whatever they are dressed up as', () => {
  assert.ok(BAD.length >= 150);
  assert.deepEqual(BAD.filter((s) => hideSwears(s) === s), []);
  for (const [text, want] of [
    ['go fuck yourself', 'go **** yourself'],
    ['Motherfucker 7', '************ 7'],
    ['xXfuckXx', 'xX****Xx'],
    ['f.u.c.k this', '******* this'],
    ['sen bir orospu çocuğusun', 'sen bir ****** çocuğusun'],
    ['👍 siktir 👍', '👍 ****** 👍'],
    ['f u c k', '* * * *'],
    ['sikerim', '*******'],
    ['götünden', '********'],
    ['amına sokayım', '***** *******'],
    ['epsteinhitler', '*************'],
    ['pedophilia', '**********'],
    ['你真是个大傻逼啊', '你真是个***啊'],
    ['操 你 妈', '* * *'],
  ]) assert.equal(hideSwears(text!), want);
});
test('what the game itself writes is never covered', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []; });
  const words = new Set(files('src').filter((f) => !/[/\\]swears(?:\.ts|[/\\])/.test(f)).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'((?:[^'\\\n]|\\.)+)'|`([^`]+)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3]!)));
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
