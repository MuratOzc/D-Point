import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { REPORT_DAYS, cleanReport, type Report } from '../../src/net/report.ts';
import { mapName } from './names.ts';
import { REPORT_FILE } from './reports.ts';

const DAY = 86_400_000, SLOW_FPS = 40, ENOUGH = 3, WORST = 12, FAULTS = 15, ROWS = 20;
export interface SpeedRow { name: string; reports: number; fps: number; low: number; slow: number; workMs: number | null; gpuMs: number | null; loadS: number | null; }
export interface Speed {
  reports: number; measured: number; battles: number; cut: number; lost: number; gaveUp: number;
  fps: number | null; low: number | null; slow: number | null; loadS: number | null;
  worst: SpeedRow[]; cards: SpeedRow[]; threads: SpeedRow[]; maps: SpeedRow[]; settings: SpeedRow[]; devices: SpeedRow[]; versions: SpeedRow[];
  faults: { text: string; times: number; version: string; devices: string[] }[];
}

const present = (l: (number | null)[]) => l.filter((n): n is number => n !== null);
const middle = (l: number[]) => (l.length ? l.toSorted((a, b) => a - b)[Math.floor((l.length - 1) / 2)]! : null);
const SYSTEM: Record<Report['system'], string> = { windows: 'Windows', mac: 'Mac', linux: 'Linux', android: 'Android', ios: 'iPhone or iPad', other: 'Other system' };
const word = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const deviceOf = (r: Report) => `${SYSTEM[r.system]}, ${word(r.browser)}`;

type Measured = Report & { fps: number; low: number };
function rows(list: readonly Measured[], name: (r: Measured) => string | null): SpeedRow[] {
  const by = new Map<string, Measured[]>();
  for (const r of list) { const n = name(r); if (n !== null) by.set(n, [...(by.get(n) ?? []), r]); }
  return [...by].map(([n, l]) => ({ name: n, reports: l.length, fps: middle(l.map((r) => r.fps))!, low: middle(l.map((r) => r.low))!, slow: l.filter((r) => r.fps < SLOW_FPS).length / l.length, workMs: middle(present(l.map((r) => r.workMs))), gpuMs: middle(present(l.map((r) => r.gpuMs))), loadS: middle(present(l.map((r) => r.loadS))) }));
}

export function speedOf(all: readonly Report[]): Speed {
  const good = all.filter((r): r is Measured => r.fps !== null && r.low !== null), battles = all.filter((r) => r.mode !== null), most = (l: SpeedRow[]) => l.sort((a, b) => b.reports - a.reports || a.fps - b.fps).slice(0, ROWS);
  const faults = new Map<string, { times: number; version: string; devices: Set<string> }>();
  for (const r of all) for (const text of r.faults) {
    const f = faults.get(text) ?? { times: 0, version: r.version, devices: new Set<string>() };
    f.times++;
    f.version = r.version;
    f.devices.add(deviceOf(r));
    faults.set(text, f);
  }
  const setting = (r: Report) => `${word(r.quality)}${r.choice === 'auto' ? ', chosen by the game' : r.choice === 'custom' ? ', mixed by hand' : ''}`;
  return {
    reports: all.length, measured: good.length, battles: battles.length, cut: battles.filter((r) => r.end === 'cut').length, lost: battles.filter((r) => r.lost > 0).length, gaveUp: all.filter((r) => r.end === 'loading').length,
    fps: middle(good.map((r) => r.fps)), low: middle(good.map((r) => r.low)), slow: good.length ? good.filter((r) => r.fps < SLOW_FPS).length / good.length : null, loadS: middle(present(battles.map((r) => r.loadS))),
    worst: rows(good, (r) => `${r.card}, ${r.map && mapName(r.map)}, ${word(r.quality)}`).filter((r) => r.reports >= ENOUGH).sort((a, b) => a.fps - b.fps || a.low - b.low).slice(0, WORST),
    cards: most(rows(good, (r) => r.card)), threads: most(rows(good, (r) => r.threads === null ? null : `${r.threads} ${r.threads === 1 ? 'thread' : 'threads'}`)), maps: most(rows(good, (r) => r.map && mapName(r.map))), settings: most(rows(good, setting)), devices: most(rows(good, deviceOf)),
    versions: rows(good, (r) => r.version).reverse().slice(0, ROWS),
    faults: [...faults].map(([text, f]) => ({ text, times: f.times, version: f.version, devices: [...f.devices].slice(0, 4) })).sort((a, b) => b.times - a.times).slice(0, FAULTS),
  };
}

/** Every line is checked again: a file may have been edited by hand or torn by a power cut. */
export async function readReports(folder: string, days: number, now = Date.now()): Promise<Report[]> {
  const from = new Date(now - (Math.min(days, REPORT_DAYS) - 1) * DAY).toISOString().slice(0, 10), names = await readdir(folder).catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return []; throw e; }), out: Report[] = [];
  for (const n of names.sort()) {
    if ((REPORT_FILE.exec(n)?.[1] ?? '') < from) continue;
    for (const text of (await readFile(join(folder, n), 'utf8')).split('\n')) { try { const r = cleanReport(JSON.parse(text)); if (r) out.push(r); } catch { } }
  }
  return out;
}
