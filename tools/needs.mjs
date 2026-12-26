// Writes src/view/prepare/needs.json: the files a battle loads, by map and era. Run it when a map gets other models or pictures.
//   node tools/needs.mjs http://localhost:5173 [map ...]     with maps, only their lists are made anew
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const [address, ...only] = process.argv.slice(2), file = fileURLToPath(new URL('../src/view/prepare/needs.json', import.meta.url)), MAPS = ['valley', 'city', 'desert', 'snow', 'coast'], ERAS = ['ww2', 'modern'];
await slot('browser');
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 180000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const seen = new Map();
async function record(map, era) {
  const page = await browser.newPage(), got = new Set();
  await page.setCacheEnabled(false);
  page.on('request', (r) => { const m = /\/assets\/((?:air|buildings|crew|foliage|fx|houses|men|props|terrain|vehicles)\/[^?]+?)(\.bin)?(\?|$)/.exec(r.url()); if (m) got.add(m[1]); });
  await page.goto(`${address}/?auto=solo&map=${map}&era=${era}&seed=7&bots=2`, { waitUntil: 'load' });
  await page.waitForFunction('window.ready === true', { timeout: 150000 });
  await new Promise((r) => { setTimeout(r, 2500); });
  await page.close();
  seen.set(`${map} ${era}`, got);
  console.log(map, era, got.size);
}
const old = only.length ? JSON.parse(readFileSync(file, 'utf8')) : {};
for (const map of only.length ? only : MAPS) for (const era of ERAS) await record(map, era);
await browser.close();
const lists = [...seen.values()], every = (sets) => [...sets[0]].filter((p) => sets.every((s) => s.has(p)));
const all = only.length ? old.all : every(lists), out = { ...old, all };
if (!only.length) for (const era of ERAS) out[era] = every([...seen].filter(([k]) => k.endsWith(` ${era}`)).map(([, s]) => s)).filter((p) => !all.includes(p));
for (const map of only.length ? only : MAPS) out[map] = [...new Set(ERAS.flatMap((era) => [...seen.get(`${map} ${era}`)].filter((p) => !out.all.includes(p) && !out[era].includes(p))))];
writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
console.log(Object.entries(out).map(([k, l]) => `${k} ${l.length}`).join(', '));
process.exit(0);
