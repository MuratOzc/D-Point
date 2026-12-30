const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg', NOW_MS = 5000, PAST_MS = 60_000, MORE = 100, STEP_MS = 1000 / 60;

function el(tag, more = {}, ...inside) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(more)) if (v != null) e.setAttribute(k, v);
  e.append(...inside.flat().filter((x) => x != null && x !== '').map((x) => (typeof x === 'number' ? String(x) : x)));
  return e;
}
function draw(tag, more = {}, ...inside) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(more)) e.setAttribute(k, v);
  e.append(...inside);
  return e;
}

const midnight = (back = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d.getTime(); };
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }), dayYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const thatDay = (t) => (new Date(t).getFullYear() === new Date().getFullYear() ? day : dayYear).format(t);
const when = (t) => `${t >= midnight() ? 'Today' : t >= midnight(1) ? 'Yesterday' : thatDay(t)} ${clock.format(t)}`;
const number = new Intl.NumberFormat('en-GB');
function long(ms, days = false) {
  const s = Math.round(ms / 1000), min = Math.round(s / 60), h = Math.floor(min / 60);
  if (s < 60) return `${s} s`;
  if (min < 60) return `${min} min`;
  if (days && h >= 48) return `${Math.floor(h / 24)} days ${h % 24} h`;
  return h < 24 && min % 60 ? `${h} h ${min % 60} min` : `${number.format(Math.round(min / 60))} h`;
}
const many = (n, one, more = `${one}s`) => `${number.format(n)} ${n === 1 ? one : more}`;
const list = (names) => { const n = new Map(); for (const x of names) n.set(x, (n.get(x) ?? 0) + 1); return [...n].map(([x, k]) => (k > 1 ? `${x} (${k})` : x)).join(', '); };
const SIDE = { blue: 'Blue', red: 'Red' };

function facts(id, rows) { $(id).replaceChildren(...rows.map(([name, value, note]) => el('div', {}, el('dt', {}, name), el('dd', {}, value, note && el('small', {}, note))))); }
function table(id, rows, columns, empty, more) {
  if (!rows.length) { $(id).replaceChildren(el('p', { class: 'empty' }, empty)); return; }
  const head = el('thead', {}, el('tr', {}, columns.map(([name, cls]) => el('th', { class: /num/.test(cls) ? 'num' : null, scope: 'col' }, name))));
  const body = el('tbody', {}, rows.map((r) => el('tr', {}, columns.map(([name, cls, cell]) => {
    const v = cell(r), [inside, extra = ''] = Array.isArray(v) ? v : [v];
    return el('td', { class: `${cls} ${extra}`.trim(), 'data-label': /wide|who|bare/.test(cls) || inside == null ? null : name }, inside);
  }))));
  $(id).replaceChildren(el('table', {}, head, body), ...(more ? [more] : []));
}
function moreOf(what, { total, rows }) {
  if (total <= rows.length) return null;
  const b = el('button', { class: 'btn more', type: 'button' }, `Show more (${number.format(total - rows.length)} left)`);
  b.addEventListener('click', () => { limits[what] = rows.length + MORE; void past(); });
  return b;
}
const named = (name, ...notes) => el('span', {}, name, notes.filter(Boolean).map((n) => el('small', {}, n)));

async function get(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (r.status === 401) { location.reload(); throw new Error('signed out'); }
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}
let heardAt = Date.now();
async function now() {
  let n;
  try { n = await get('/stats/now'); } catch (e) { $('fresh').textContent = `No answer from the server since ${clock.format(heardAt)}. Trying again.`; return; }
  heardAt = Date.now();
  const s = n.server, bots = n.lobbies.reduce((a, l) => a + l.bots, 0), late = Date.now() - n.now;
  $('fresh').textContent = `Server up for ${long(s.upS * 1000, true)}. Renewed every ${NOW_MS / 1000} seconds.`;
  alarm(n.problem);
  document.title = `${n.people.length ? `(${n.people.length}) ` : ''}D Point: statistics`;
  facts('now-facts', [
    ['People here', number.format(n.people.length)],
    ['Lobbies in use', number.format(n.lobbies.length), `of ${n.lobbiesOpen} open`],
    ['Bots fighting', number.format(bots)],
    ['One step of a battle', n.lobbies.length ? `${s.tickMs.toFixed(1)} ms` : 'At rest', n.lobbies.length ? `slowest lobby, ${STEP_MS.toFixed(0)} ms is the limit` : 'no battle is running'],
    ['Memory', `${number.format(s.memoryMb)} MB`],
  ]);
  table('here', n.people, [
    ['Name', 'who', (p) => [p.name, 'on']],
    ['Where', 'wide', (p) => (p.where === 'lobby' ? p.lobby : p.where === 'solo' ? 'Solo battle' : p.where === 'drill' ? 'Test drive' : 'Looking at the lobbies')],
    ['Map', '', (p) => p.map],
    ['Side', '', (p) => [p.team && SIDE[p.team], p.team ?? '']],
    ['Vehicle', '', (p) => p.vehicle ?? (p.where === 'lobby' ? 'None right now' : null)],
    ['Here since', 'when', (p) => `${when(p.since + late)}, ${long(n.now - p.since)}`],
    ['Ping', 'num', (p) => (p.ping === null ? null : `${p.ping} ms`)],
  ], 'Nobody is here right now.');
  $('lobbies-block').hidden = !n.lobbies.length;
  table('lobbies', n.lobbies, [
    ['Lobby', 'who', (l) => named(l.name, l.private && 'Private')],
    ['Map', 'wide', (l) => `${l.map}, ${l.era === 'ww2' ? 'Second World War' : 'Modern'}`],
    ['People', 'num', (l) => `${l.people} of ${l.max}`],
    ['Bots', 'num', (l) => number.format(l.bots)],
    ['Blue tickets', 'num', (l) => number.format(l.tickets.blue)],
    ['Red tickets', 'num', (l) => number.format(l.tickets.red)],
    ['State', '', (l) => ({ warmup: 'Warm-up', battle: 'Battle', ended: 'Results' })[l.phase]],
    ['Step, usual', 'num', (l) => `${l.tickMs.toFixed(1)} ms`],
    ['Step, longest', 'num', (l) => `${l.tickMaxMs.toFixed(0)} ms`],
  ], '');
}
function alarm(p) {
  const box = $('alarm'), [, text, code] = box.children, setting = p?.fix === 'DATA_FOLDER';
  box.hidden = !p;
  if (!p) return;
  text.textContent = setting ? `${p.text} Set DPoint:DataFolder in appsettings.json, or the environment variable DATA_FOLDER, and start the server again.` : p.text;
  code.hidden = !p.fix || setting;
  if (!code.hidden && code.textContent !== p.fix) code.textContent = p.fix;
}

const limits = {}, opened = new Set();
let last = null, turn = 0, period = 7;
try { const v = Number(localStorage.getItem('dpoint.stats.period') ?? 7); if ([0, 1, 7, 30].includes(v)) period = v; } catch { }
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';

async function speed() {
  let v;
  try { v = await get(`/stats/speed?days=${period || 90}`); } catch { return; }
  $('speed').hidden = !v;
  if (!v) return;
  const ms = (n) => (n === null ? null : `${n.toFixed(1)} ms`), share = (n) => `${Math.round(n * 100)} %`, seconds = (n) => (n === null ? null : `${n} s`);
  facts('speed-facts', [
    ['Reports', number.format(v.reports), many(v.battles, 'battle')],
    ['Frames a second', v.fps ?? 'None', v.fps && `slowest 1 %: ${v.low}`],
    ['Battles below 40', v.slow === null ? 'None' : share(v.slow)],
    ['Time to load', seconds(v.loadS) ?? 'None', v.gaveUp ? `${number.format(v.gaveUp)} left while loading` : null],
    ['Broke off', v.battles ? share(v.cut / v.battles) : 'None', 'the page died in the battle'],
    ['Lost the picture', v.battles ? share(v.lost / v.battles) : 'None', 'the graphics card gave up'],
  ]);
  const measured = (v) => v ?? ['Not measured', 'none'];
  const rows = (id, name, of, empty = 'No reports in this period.') => table(id, of, [
    [name, 'who', (r) => r.name],
    ['Reports', 'num', (r) => number.format(r.reports)],
    ['Frames a second', 'num', (r) => number.format(r.fps)],
    ['Slowest 1 %', 'num', (r) => number.format(r.low)],
    ['Below 40', 'num', (r) => share(r.slow)],
    ['CPU time', 'num', (r) => measured(ms(r.workMs))],
    ['GPU time', 'num', (r) => measured(ms(r.gpuMs))],
    ['Loading', 'num', (r) => measured(seconds(r.loadS))],
  ], empty);
  rows('speed-worst', 'Card, map and setting', v.worst, 'Not enough reports yet: a combination counts from three on.');
  rows('speed-cards', 'Card', v.cards);
  rows('speed-threads', 'CPU threads', v.threads, 'No report in this period tells the number of threads.');
  rows('speed-maps', 'Map', v.maps);
  rows('speed-settings', 'Setting', v.settings);
  rows('speed-devices', 'System and browser', v.devices);
  rows('speed-versions', 'Version', v.versions);
  table('speed-faults', v.faults, [
    ['Error', 'wide text', (f) => f.text],
    ['Reports', 'num', (f) => number.format(f.times)],
    ['Where', '', (f) => f.devices.join('. ')],
    ['Last in version', '', (f) => f.version],
  ], 'No errors in this period.');
}

async function past() {
  const mine = ++turn;
  $('past').classList.add('waiting');
  let p;
  try { p = await get(`/stats/past?${new URLSearchParams({ from: period ? midnight(period - 1) : 0, zone, ...limits })}`); } catch (e) { if (mine === turn) { $('past').classList.remove('waiting'); $('unread').hidden = false; $('unread').textContent = `The history could not be read. ${e.message}`; } return; }
  if (mine !== turn) return;
  $('past').classList.remove('waiting');
  $('unread').hidden = true;
  last = p;
  if (p) show(p); else { $('past').hidden = true; $('log').replaceChildren(el('p', { class: 'empty' }, 'Nothing is recorded, so there is nothing to show.')); }
}
function show(p) {
  const t = p.totals;
  facts('past-facts', [
    ['Different people', number.format(t.people), t.fresh ? `${number.format(t.fresh)} for the first time` : null],
    ['Visits', number.format(t.visits)],
    ['Battles online', number.format(t.online)],
    ['Battles alone', number.format(t.solo)],
    ['Test drives', number.format(t.drills)],
    ['Most at the same time', t.most ? number.format(t.most.n) : '0', t.most && when(t.most.at)],
    ['Usual visit', t.visits ? long(t.usualMs) : 'None', t.visits ? 'half are shorter, half longer' : null],
    ['Longest visit', t.longest ? long(t.longest.ms) : 'None', t.longest && `${t.longest.name}, ${thatDay(t.longest.at)}`],
    ['Time in all', long(t.ms)],
  ]);
  $('days').closest('figure').hidden = p.days.length < 2;
  $('days-title').textContent = { day: 'Per day', week: 'Per week', month: 'Per month' }[p.unit];
  charts();
  $('week-block').hidden = p.days.length < 2 || !t.visits;
  week(p.week);
  balance(p.balance);
  table('people', p.people.rows, [
    ['Name', 'who', (x) => [named(x.name, x.also.length > 0 && `also ${x.also.slice(0, 4).join(', ')}`), x.here ? 'on' : '']],
    ['Last here', 'when span', (x) => (x.here ? 'Now' : when(x.last))],
    ['First here', 'when span', (x) => `${when(x.first)}${x.isNew ? ', new' : ''}`],
    ['Visits', 'num', (x) => number.format(x.visits)],
    ['Time', 'num', (x) => long(x.ms)],
    ['Battles online', 'num', (x) => number.format(x.online)],
    ['Battles alone', 'num', (x) => number.format(x.solo)],
    ['Test drives', 'num', (x) => number.format(x.drills)],
    ['Wins', 'num', (x) => number.format(x.wins)],
    ['Kills', 'num', (x) => number.format(x.kills)],
    ['Deaths', 'num', (x) => number.format(x.deaths)],
    ['Favourite vehicle', 'span', (x) => x.vehicle],
    ['Favourite map', 'span', (x) => x.map],
  ], 'Nobody came in this period.', moreOf('people', p.people));
  table('visits', p.visits.rows, [
    ['Name', 'who', (v) => [v.name, v.here ? 'on' : '']],
    ['When', 'when', (v) => when(v.from)],
    ['How long', 'num', (v) => (v.here ? `${long(v.ms)} so far` : long(v.ms))],
    ['What', 'wide', (v) => [v.online.length && `${many(v.online.length, 'battle')} online: ${list(v.online)}`, v.solo.length && `${many(v.solo.length, 'battle')} alone: ${list(v.solo)}`, v.drills.length && `${many(v.drills.length, 'test drive')}: ${list(v.drills)}`].filter(Boolean).join('. ') || 'Only looked around'],
  ], 'No visits in this period.', moreOf('visits', p.visits));
  table('battles', p.battles.rows, [
    ['Start', 'when wide', (b) => when(b.from)],
    ['Map', 'who', (b) => named(b.map, b.lobby === null ? 'Alone against bots' : `${b.lobby}${b.private ? ', private' : ''}${b.bots ? `, ${many(b.bots, 'bot')}` : ''}`)],
    ['Length', 'num', (b) => (b.end === 'unknown' ? null : long(b.secs * 1000))],
    ['Result', 'wide', (b) => result(b)],
    ['Who took part', 'wide', (b) => fighters(b)],
    ['Best player', '', (b) => b.best],
  ], 'No battles in this period.', moreOf('battles', p.battles));
  const KIND = { start: 'Start', stop: 'Stop', lost: 'Ended badly', error: 'Error', refused: 'Refused' };
  table('log', p.log.rows, [
    ['When', 'when bare', (l) => when(l.at)],
    ['What', 'bare', (l) => el('span', { class: `kind kind-${l.kind}` }, KIND[l.kind])],
    ['', 'wide text', (l) => (l.times > 1 ? `${l.text} (${number.format(l.times)} times)` : l.text)],
  ], 'Nothing happened in this period.', moreOf('log', p.log));
  if (p.broken) $('log').append(el('p', { class: 'note' }, `${many(p.broken, 'line')} of the record could not be read and ${p.broken === 1 ? 'was' : 'were'} left out, as happens when the power fails in the middle of writing.`));
}
function week(rows) {
  const most = Math.max(...rows.flat()), days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], two = (h) => String(h % 24).padStart(2, '0'), one = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
  const say = (v) => (v === null ? 'not yet' : v === 0 ? 'nobody' : v < 0.1 ? 'less than 0.1' : one.format(v));
  const cell = (d, v, h) => {
    const c = el('td', { 'aria-label': say(v), tabindex: v ? 0 : null, class: v ? 'some' : null }), show = () => {
      const box = $('week');
      box.querySelector('.tip')?.remove();
      const t = el('div', { class: 'tip' }, el('div', {}, `${days[d]}, ${two(h)}:00 to ${two(h + 1)}:00`), el('b', {}, say(v)));
      box.append(t);
      t.style.left = `${Math.min(Math.max(0, c.offsetLeft + c.offsetWidth / 2 - t.offsetWidth / 2), box.clientWidth - t.offsetWidth)}px`;
      t.style.top = `${c.offsetTop - t.offsetHeight - 6}px`;
    }, hide = () => $('week').querySelector('.tip')?.remove();
    if (v) c.style.setProperty('--much', `${Math.round(15 + 85 * v / most)}%`);
    for (const e of ['pointerenter', 'focus']) c.addEventListener(e, show);
    for (const e of ['pointerleave', 'blur']) c.addEventListener(e, hide);
    return c;
  };
  $('week').replaceChildren(el('table', { class: 'heat' },
    el('thead', {}, el('tr', {}, el('td'), rows[0].map((_, h) => el('th', { scope: 'col' }, two(h))))),
    el('tbody', {}, rows.map((r, d) => el('tr', {}, el('th', { scope: 'row' }, days[d].slice(0, 3)), r.map((v, h) => cell(d, v, h)))))));
}
function balance({ eras, maps }) {
  const share = (n, of) => (of ? `${Math.round(n / of * 100)} %` : null), each = (k, d) => (k + d ? (d ? (k / d).toFixed(1) : `${k} to 0`) : null), foes = (l) => l.map((f) => `${f.name} (${number.format(f.times)})`).join(', ');
  const count = (n) => (n ? number.format(n) : null);
  $('balance').replaceChildren(...(eras.length ? eras.flatMap(({ era }) => ['vehicles', 'foes', 'pairs'].map((x) => el('div', { class: 'block' }, el('h3', {}, { vehicles: 'What people drive', foes: 'Who dies to whom', pairs: 'One-sided duels' }[x], el('small', {}, era === 'ww2' ? 'Second World War' : 'Modern')), el('div', { id: `${x}-${era}` })))) : [el('p', { class: 'empty' }, 'No battles in this period.')]));
  for (const { era, vehicles, unused, pairs } of eras) {
    const driven = vehicles.filter((v) => v.secs), fought = vehicles.filter((v) => v.beats.length || v.losesTo.length || v.unaided);
    table(`vehicles-${era}`, driven, [
      ['Vehicle', 'who', (v) => named(v.name, v.kind)],
      ['Time', 'num', (v) => long(v.secs * 1000)],
      ['Share', 'num', (v) => share(v.share, 1)],
      ['People', 'num', (v) => number.format(v.people)],
      ['Battles online', 'num', (v) => number.format(v.battles)],
      ['Won', 'num', (v) => share(v.won, v.decided)],
      ['Battles alone', 'num', (v) => number.format(v.alone)],
      ['Kills', 'num', (v) => count(v.kills)],
      ['Losses', 'num', (v) => count(v.deaths)],
      ['Kills per loss', 'num', (v) => each(v.kills, v.deaths)],
      ['The same for bots', 'num', (v) => each(v.botKills, v.botDeaths)],
    ], 'Nobody drove anything.', unused.length ? el('p', { class: 'note' }, `Never driven: ${unused.join(', ')}.`) : null);
    table(`foes-${era}`, fought.sort((a, b) => b.deaths + b.botDeaths - a.deaths - a.botDeaths), [
      ['Vehicle', 'who', (v) => named(v.name, v.kind)],
      ['Losses', 'num', (v) => number.format(v.deaths + v.botDeaths)],
      ['Mostly to', 'wide', (v) => foes(v.losesTo)],
      ['To no enemy', 'num', (v) => count(v.unaided)],
      ['Kills', 'num', (v) => number.format(v.kills + v.botKills)],
      ['Mostly of', 'wide', (v) => foes(v.beats)],
    ], 'No kills on record yet.', el('p', { class: 'note' }, 'Battles online, people and bots together. No enemy means a crash, a fall, deep water or leaving the battle area.'));
    table(`pairs-${era}`, pairs, [
      ['Winner', 'who', (r) => named(r.strong, r.strongKind)],
      ['Loser', 'who', (r) => named(r.weak, r.weakKind)],
      ['Kills', 'num', (r) => number.format(r.wins)],
      ['The other way', 'num', (r) => number.format(r.losses)],
      ['Share', 'num', (r) => share(r.wins, r.wins + r.losses)],
    ], 'None yet: a pair counts from ten kills on, when one side has at least 70 % of them.');
  }
  table('balance-maps', maps, [
    ['Map', 'who', (m) => m.name],
    ['Battles online', 'num', (m) => number.format(m.battles)],
    ['Blue won', 'num', (m) => number.format(m.blue)],
    ['Red won', 'num', (m) => number.format(m.red)],
    ['Draws', 'num', (m) => number.format(m.draw)],
    ['Not finished', 'num', (m) => number.format(m.unfinished)],
    ['Usual length', 'num', (m) => (m.secs === null ? null : long(m.secs * 1000))],
    ['Battles alone', 'num', (m) => number.format(m.alone)],
  ], 'No battles in this period.');
}
function result(b) {
  const side = SIDE[b.winner];
  const words = { won: 'Won', lost: 'Lost', draw: 'Draw', left: b.lobby === null ? 'Left before the end' : 'Everybody left', stop: 'Server was stopped', crash: 'Broke off, the server crashed', open: 'Still running', unknown: 'No news of the end' };
  if (words[b.end]) return words[b.end];
  return [side ? `${side} won${{ tickets: '', nuke: ' with the nuclear strike', time: ' on time' }[b.end] ?? ''}` : 'Draw', b.winner ?? ''];
}
function fighters(b) {
  if (b.lobby === null) { const m = b.people[0]; return `${m.name}, ${m.vehicle}, ${many(m.kills, 'kill')}, ${many(m.deaths, 'death')}`; }
  const id = `${b.from} ${b.lobby}`, d = el('details', {}, el('summary', {}, b.people.length > 3 ? `${b.people.slice(0, 2).map((m) => m.name).join(', ')} and ${b.people.length - 2} more` : `${b.people.map((m) => m.name).join(', ')}`),
    el('ul', {}, b.people.map((m) => el('li', { class: m.team }, el('b', {}, m.name), `, ${m.vehicle}, ${many(m.score, 'point')}, ${many(m.kills, 'kill')}, ${many(m.deaths, 'death')}`))));
  d.open = opened.has(id);
  d.addEventListener('toggle', () => { if (d.open) opened.add(id); else opened.delete(id); });
  return d;
}

function charts() {
  if (!last) return;
  const { days, hours, unit } = last, at = (d) => new Date(`${d}T12:00:00`);
  const name = (d) => (unit === 'month' ? new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(at(d)) : `${unit === 'week' ? 'Week from ' : `${new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(at(d))} `}${thatDay(at(d))}`);
  if (days.length > 1) bars('days', days.map((d) => ({ ...d, name: name(d.day), tick: unit === 'month' ? new Intl.DateTimeFormat('en-GB', { month: 'short' }).format(at(d.day)) : day.format(at(d.day)) })), 58);
  const two = (h) => String(h % 24).padStart(2, '0');
  bars('hours', hours.map((h, i) => ({ ...h, name: `${two(i)}:00 to ${two(i + 1)}:00`, tick: `${two(i)}:00` })), 58);
}
function scale(max) {
  const raw = Math.max(1, max) / 4, ten = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].find((k) => k * ten >= raw) * ten);
  return { step, top: Math.ceil(Math.max(1, max) / step) * step };
}
function bars(id, data, room) {
  const svg = $(id), W = svg.clientWidth, H = svg.clientHeight, right = 4, top = 10, bottom = 26;
  if (!W) return;
  const { step, top: most } = scale(Math.max(...data.map((d) => d.visits))), left = 18 + number.format(most).length * 8, w = (W - left - right) / data.length, y = (v) => H - bottom - (v / most) * (H - top - bottom);
  const thick = Math.max(1, Math.min(14, (w * 0.8 - 2) / 2)), gap = w > 7 ? 2 : 0, every = Math.max(1, Math.ceil(room / w)), snap = id === 'hours' ? [1, 2, 3, 4, 6, 12].find((k) => k >= every) ?? 12 : every;
  const parts = [];
  for (let v = 0; v <= most; v += step) parts.push(draw('line', { class: v ? 'grid' : 'base', x1: left, x2: W - right, y1: Math.round(y(v)) + 0.5, y2: Math.round(y(v)) + 0.5 }), draw('text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' }, number.format(v)));
  const bar = (cls, x, v) => { const h = H - bottom - y(v), r = Math.min(4, thick / 2, h); return draw('path', { class: cls, d: `M${x} ${H - bottom}V${y(v) + r}Q${x} ${y(v)} ${x + r} ${y(v)}H${x + thick - r}Q${x + thick} ${y(v)} ${x + thick} ${y(v) + r}V${H - bottom}Z` }); };
  const slots = data.map((d, i) => {
    const x = left + i * w, from = x + (w - 2 * thick - gap) / 2, g = draw('g', { role: 'img', tabindex: i === data.length - 1 ? 0 : -1, 'aria-label': `${d.name}: ${many(d.people, 'person', 'people')}, ${many(d.visits, 'visit')}` });
    g.append(draw('rect', { class: 'slot', x, y: top, width: w, height: H - top - bottom }));
    if (d.visits) g.append(bar('people', from, d.people), bar('visits', from + thick + gap, d.visits));
    if ((id === 'hours' ? i : data.length - 1 - i) % snap === 0) parts.push(draw('text', { x: Math.min(Math.max(x + w / 2, left + 12), W - 20), y: H - 7, 'text-anchor': 'middle' }, d.tick));
    g.addEventListener('pointerenter', () => tip(svg, x + w / 2, d));
    g.addEventListener('pointerleave', () => tip(svg));
    g.addEventListener('focus', () => tip(svg, x + w / 2, d));
    g.addEventListener('blur', () => tip(svg));
    return g;
  });
  slots.forEach((g, i) => g.addEventListener('keydown', (e) => {
    const to = slots[i + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? NaN)];
    if (!to) return;
    g.setAttribute('tabindex', -1);
    to.setAttribute('tabindex', 0);
    to.focus();
    e.preventDefault();
  }));
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.replaceChildren(...parts, ...slots);
}
function tip(svg, x, d) {
  const box = svg.parentElement;
  box.querySelector('.tip')?.remove();
  if (!d) return;
  const t = el('div', { class: 'tip' }, el('div', {}, d.name), el('div', {}, el('b', {}, number.format(d.people)), d.people === 1 ? ' person, ' : ' people, ', el('b', {}, number.format(d.visits)), d.visits === 1 ? ' visit' : ' visits'));
  box.append(t);
  t.style.left = `${Math.min(Math.max(0, x - t.offsetWidth / 2), box.clientWidth - t.offsetWidth)}px`;
  t.style.top = `${svg.getBoundingClientRect().top - box.getBoundingClientRect().top - t.offsetHeight + 6}px`;
}

if (location.search) history.replaceState(null, '', `/stats${location.hash}`);
for (const r of document.querySelectorAll('input[name=period]')) {
  r.checked = Number(r.value) === period;
  r.addEventListener('change', () => {
    period = Number(r.value);
    for (const k of Object.keys(limits)) delete limits[k];
    try { localStorage.setItem('dpoint.stats.period', String(period)); } catch { }
    void past();
    void speed();
  });
}
function tab() {
  const links = [...document.querySelectorAll('nav a')], on = links.find((a) => a.hash === location.hash) ?? links[0];
  for (const a of links) if (a === on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  for (const s of document.querySelectorAll('section')) s.hidden = `#/${s.dataset.tab}` !== on.hash;
  document.querySelector('.period').hidden = on.hash === '#/now';
  charts();
  scrollTo(0, 0);
}
addEventListener('hashchange', tab);
tab();
$('table').href = `/stats/table?${new URLSearchParams({ zone, comma: (1.5).toLocaleString().includes(',') ? ';' : ',' })}`;
let width = 0;
new ResizeObserver(() => { if (innerWidth !== width) { width = innerWidth; charts(); } }).observe(document.body);
const often = (f, ms) => { const go = () => { if (!document.hidden) void f(); }; setInterval(go, ms); document.addEventListener('visibilitychange', go); void f(); };
often(now, NOW_MS);
often(past, PAST_MS);
often(speed, PAST_MS);
