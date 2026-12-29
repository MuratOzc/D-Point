import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { roster } from '../../src/content/index.ts';
import { DECALS } from '../../src/content/looks.ts';
import { AIR, EVERYONE, GROUND, JET, MODERN_GROUND, PLANE, ROTOR, WW2_GROUND } from '../../src/menu/tips/craft.ts';
import { MAP_TIPS, SMALL_TIPS } from '../../src/menu/tips/maps.ts';
import { ACTIONS } from '../../src/play/input/keys.ts';
import { cleanSettings } from '../../src/play/store.ts';
import { en } from '../../src/words/en/index.ts';
import { tr } from '../../src/words/tr/index.ts';
import { zh } from '../../src/words/zh/index.ts';
import { MAPS } from '../../src/world/maps/list.ts';
import { LANGS, detectLang, lang, merge, named, phrase, setLang, smallFirst, t, told } from '../../src/words/index.ts';

function checkFormatted(samples: readonly string[], label: string): void {
  for (const s of samples) {
    assert.ok(s.length > 0, `${label}: empty string`);
    assert.doesNotMatch(s, /\b(?:undefined|NaN)\b/, `${label}: ${s}`);
  }
}

test('defaults to English in Node and ignores invalid language codes', () => {
  assert.equal(detectLang(), 'en');
  assert.equal(lang(), 'en');
  setLang('zh');
  assert.equal(lang(), 'zh');
  setLang('invalid' as never);
  assert.equal(lang(), 'en');
});

test('merge falls back to English for missing nested entries', () => {
  const base = { a: 'one', nested: { x: 'base-x', y: 'base-y' } };
  const merged = merge(base, { nested: { y: 'patch-y' } });
  assert.deepEqual(merged, { a: 'one', nested: { x: 'base-x', y: 'patch-y' } });
  assert.equal(merge(base, undefined), base);
});

test('all languages provide every menu section and clean formatted strings', () => {
  try {
    for (const code of LANGS) {
      setLang(code);
      assert.equal(lang(), code);
      const w = t();
      for (const section of ['common', 'start', 'options', 'graphics', 'deploy', 'garage', 'war'] as const) {
        assert.ok(w[section], `${code}.${section} missing`);
      }
      checkFormatted([
        w.common.againIn(5),
        w.common.againInNum(5),
        w.common.pointsShort(120),
        w.common.shortNum(30),
        w.common.ofTotal(3, 5),
        w.common.startsIn('0:15'),
        w.common.percent(70),
        w.start.changingGraphics(75),
        w.start.slowAsk(22),
        w.start.noCardOpenTab.join('chrome://settings'),
        w.start.solo.versus(6, 6),
        w.start.online.timeLeft('4:20'),
        w.start.online.nextMapIn('0:30'),
        w.start.online.renameIn(10),
        w.options.keys.takeOff('Space'),
        w.options.keys.putAllBack('key'),
        w.options.keys.pressA('key'),
        w.options.keys.sameAs('key', ['Fire']),
        w.options.keys.onlyInSight('Fire'),
        w.options.keys.onlyOutside('Zoom'),
        w.options.keys.isNow('F', 'Repair'),
        w.options.keys.lostSome('Smoke'),
        w.options.keys.lostNone('Smoke', 'key'),
        w.options.keys.isFree('G'),
        w.options.keys.restoredOne('Fire'),
        w.options.keys.restoredAll('key'),
        w.options.keys.hintPad('LB'),
        w.options.keys.asksPad('LB', 'Menu'),
        w.options.keys.labelOf('Fire', false, 'key', 'Space'),
        w.graphics.autoFits('High', 'RTX 4070'),
        w.graphics.readout(60, '1920x1080', null),
        w.deploy.stayWith(w.common.blocs.germany),
        w.deploy.joinSide(w.common.blocs.allies),
        w.deploy.andMore(4),
        w.deploy.botsCount(2, true),
        w.deploy.startLabel('A'),
        w.deploy.readyIn(3),
        w.deploy.loads.roundLabel('APHE', 12, 30),
        w.deploy.bot.broken('Engine'),
        w.deploy.bot.out('Driver'),
        w.deploy.bot.more(2),
        w.deploy.bot.atSite('A'),
        w.deploy.bot.fromSite('200 m', 'B'),
        w.deploy.bot.up('400 m'),
        w.deploy.bot.fight('A'),
        w.deploy.bot.taking('A'),
        w.deploy.bot.heading('B', '300 m'),
        w.deploy.bot.holding('C'),
        w.deploy.bot.guarding('A', '100 m'),
        w.deploy.bot.repairing('B'),
        w.deploy.bot.resupplying('A'),
        w.deploy.bot.patrol('A'),
        w.deploy.bot.strike('B'),
        w.garage.points(250),
        w.garage.goesThroughShare('80 %'),
        w.garage.destroys(w.garage.everyTime),
        w.garage.timesIn10(7),
        w.garage.tipFromHere(true, 120, 35),
        w.garage.facts.rpm(10),
        w.garage.facts.reloadS(6),
        w.garage.facts.magazine(4),
        w.garage.facts.powerText(700, '12.5'),
        w.garage.facts.speedText(60, 12),
        w.garage.facts.turretSled(45),
        w.garage.facts.turretFixed(20),
        w.garage.facts.degPerSec(24),
        w.garage.facts.sightText([4, 8], true),
        w.garage.facts.elevation(-8, 20),
        w.war.removeName('Guest'),
        w.war.removeAsk('Guest'),
        w.war.votesLabel(w.common.maps.valley, 2),
        w.war.killWord(1),
        w.war.killWord(3),
        w.war.ofTeam(12),
        w.war.ordinal(1),
        w.war.ordinal(2),
        w.war.ordinal(3),
        w.war.ordinal(11),
        w.war.vehicleIn('0:12'),
        w.war.tooManyMsg(4),
        w.war.tooMuchRadio(4),
      ], code);
    }
    setLang('zh');
    assert.notEqual(t().start.playOnline, 'Play online');
    setLang('tr');
    assert.notEqual(t().start.playOnline, 'Play online');
  } finally {
    setLang('en');
  }
});

test('cleanSettings keeps supported languages and resets invalid values', () => {
  assert.equal(cleanSettings({ language: 'zh' }).language, 'zh');
  assert.equal(cleanSettings({ language: 'tr' }).language, 'tr');
  assert.equal(cleanSettings({ language: 'en' }).language, 'en');
  assert.equal(cleanSettings({ language: 'invalid' }).language, 'en');
});

const root = new URL('../../', import.meta.url), HOLE = /\{\d\}/g;
/** Every English text of the sources, with {0}, {1} where something is put in, and apart from them the ones tagged with `phrase`. */
const texts = new Set<string>(), tagged = new Set<string>();
for (const f of ['src', 'server'].flatMap((dir) => readdirSync(new URL(dir, root), { recursive: true }).map((x) => `${dir}/${String(x).replaceAll('\\', '/')}`))) {
  if (!/\.tsx?$/.test(f) || f.startsWith('src/words/')) continue;
  const visit = (n: ts.Node): void => {
    if (ts.isStringLiteral(n) || ts.isTemplateLiteral(n)) {
      const text = ts.isTemplateExpression(n) ? n.templateSpans.reduce((all, s, i) => `${all}{${i}}${s.literal.text}`, n.head.text) : n.text;
      (ts.isTaggedTemplateExpression(n.parent) && n.parent.tag.getText() === 'phrase' ? tagged : texts).add(text);
    }
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile(f, readFileSync(new URL(f, root), 'utf8'), ts.ScriptTarget.Latest, true));
}
const keysOf = (o: object, at = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v && !Array.isArray(v) ? keysOf(v, `${at}${k}.`) : [`${at}${k}`]));

test('every language says everything English says', () => {
  const own = ['common.maps', 'common.shellKind', 'start.solo.versus'];
  for (const [code, pack] of Object.entries({ zh, tr })) {
    const has = new Set(keysOf(pack)), missing = keysOf(en).filter((k) => !has.has(k) && !own.some((o) => k.startsWith(o)));
    assert.deepEqual(missing, [], code);
  }
});

test('every sentence of the battle display is there in every language, and no other', () => {
  for (const [code, { phrases }] of Object.entries({ zh, tr })) assert.deepEqual(Object.keys(phrases!).sort(), [...tagged].sort(), code);
});

test('every translation keeps the places for names and numbers', () => {
  const places = (s: string) => (s.match(HOLE) ?? []).sort().join();
  for (const { phrases, news, names } of [zh, tr]) for (const [k, v] of [phrases, news, names].flatMap((x) => Object.entries(x!))) assert.equal(places(v!), places(k), k);
});

test('names and news are still worded as the game and the server word them', () => {
  /** Put together from pieces where they are said. */
  const made = [/^(Hull|Turret) (front|side|rear)$/, /^(Not enough|The enemy has dropped|Your team has dropped|The strike aircraft)/, /^\{0\}\. You fight for/];
  for (const { news } of [zh, tr]) assert.deepEqual(Object.keys(news!).filter((k) => !texts.has(k) && !made.some((m) => m.test(k))), []);
  const parts = new Set((['ww2', 'modern'] as const).flatMap((era) => roster(era).flatMap((d) => [...d.plates, ...d.modules].map((p) => p.name))));
  const bare = (k: string) => k.replace(/^(Left|Right) /, '').replace(/, (left|right)$/, '').toLowerCase(), all = new Set([...texts, ...parts].map(bare));
  for (const { names } of [zh, tr]) assert.deepEqual(Object.keys(names!).filter((k) => !k.includes('{') && !all.has(bare(k)) && !made.some((m) => m.test(k))), []);
});

test('the parts and texts of every vehicle, the tips and the badges have words in every language', () => {
  const left = (s: string) => { const now = named(s).split(/[ ,]+/); return s.split(/[ ,]+/).some((w) => /^[A-Z]?[a-z']{4,}$/.test(w) && !/^(Radar|radar|Maybach|Ford|Cadillac|Arbalet|Tatra|Olvar|Oilgear|Torqmatic|Flakvisier|Longbow|Saukopf|panel|[Rr]otor|turbo|transfer|Pilot)$/.test(w) && now.includes(w)); }, said: string[] = [...DECALS.filter((d) => d.kind === 'badge').map((d) => d.name), ...DECALS.map((d) => d.blurb), ...MAPS.flatMap((m) => [m.place, m.blurb])], tips = [...Object.values(MAP_TIPS), ...Object.values(SMALL_TIPS), EVERYONE, GROUND, WW2_GROUND, MODERN_GROUND, AIR, PLANE, JET, ROTOR].flat().filter((x) => typeof x === 'string');
  const parts = new Set<string>();
  for (const era of ['ww2', 'modern'] as const) for (const d of roster(era)) { said.push(d.blurb!, ...d.tips); for (const p of [...d.plates, ...d.modules]) parts.add(p.name); }
  try {
    for (const code of ['zh', 'tr'] as const) {
      setLang(code);
      assert.deepEqual(said.filter((s) => named(s) === s), [], code);
      assert.deepEqual(tips.filter((s) => told(s) === s), [], code);
      assert.deepEqual([...parts].filter((s) => left(s)), [], code);
    }
  } finally { setLang('en'); }
});

test('English passes names and refusals through, Turkish bends its own words', () => {
  try {
    setLang('en');
    for (const s of ['This lobby is full', 'Germany is full', 'Redeploying in 5 s']) assert.equal(told(s), s);
    assert.equal(named('Front armour'), 'Front armour');
    assert.equal(phrase`Wind ${5} m`, 'Wind 5 m');
    setLang('tr');
    assert.equal(told('This lobby is full'), 'Bu lobi dolu');
    assert.equal(told('Germany is full. You fight for Allies'), 'Almanya tarafı dolu. Tarafın: Müttefikler');
    assert.equal(told('Graphics set to Low, the last battle was slow'), 'Son savaş yavaş olduğu için grafikler Düşük ayarına alındı');
    assert.equal(told('Some new sentence'), 'Some new sentence');
    assert.equal(phrase`Throttle ${70} %`, 'Gaz %70');
    assert.equal(named('Left track'), 'Sol palet');
    assert.equal(named('Left KwK 36 breech'), 'Sol KwK 36 kaması');
    assert.equal(told('Site A captured'), 'A noktası alındı');
    assert.equal(smallFirst('İleri uç'), 'ileri uç');
    assert.equal(smallFirst('Isı tuzağı'), 'ısı tuzağı');
  } finally {
    setLang('en');
  }
});
