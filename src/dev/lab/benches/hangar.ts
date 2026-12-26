import type { ShellType } from '../../../core/types/weapons.ts';
import type { VehicleId } from '../../../core/types/ids.ts';
import { getDef } from '../../../content/index.ts';
import { cleanDress } from '../../../content/looks.ts';
import { Hangar, type HangarMode } from '../../../view/scenes/hangar.ts';
import { gpu } from '../../../view/xray/gpu.ts';
import type { Bench } from '../main.ts';

export default async function run({ params, canvas }: Bench): Promise<void> {
  canvas.style.display = 'none';
  if (params.has('sky')) await import('../../../view/env/sky/index.ts');
  const c = document.createElement('canvas');
  Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%' });
  document.body.append(c);
  const num = (k: string, d: number) => Number(params.get(k) ?? d), hangar = new Hangar(c);
  Object.assign(window, { hangar, gpu });
  hangar.onPick = (p) => { console.log('[lab] pick', JSON.stringify(p)); };
  if (params.has('perf')) new PerformanceObserver((l) => { for (const e of l.getEntries()) console.log(`[lab] long task ${e.duration.toFixed(0)} ms at ${e.startTime.toFixed(0)}`); }).observe({ entryTypes: ['longtask'] });
  const t0 = performance.now(), ready = new Promise<void>((done) => { hangar.onReady = (id) => { console.log(`[lab] ${id} ready after ${(performance.now() - t0).toFixed(0)} ms`); done(); }; });
  hangar.setLook(cleanDress({ foliage: params.get('foliage'), decal: params.get('decal') }, 'ground'));
  hangar.show((params.get('id') ?? 'tiger1') as VehicleId);
  hangar.setMode((params.get('mode') ?? 'showcase') as HangarMode);
  if (params.get('measure') === 'effective') hangar.setMeasure('effective');
  if (params.has('threat')) {
    const all = getDef(params.get('threat') as VehicleId).weapons.flatMap((w) => w.ammo.map((a) => a.shell)), type = params.get('shell') as ShellType | null;
    hangar.setThreat(all.find((s) => s.type === type) ?? all[0], num('dist', 500));
  }
  if (params.has('yaw') || params.has('pitch') || params.has('zoom')) hangar.view(num('yaw', -35), num('pitch', 7), num('zoom', 1));
  hangar.setOffset(num('ox', 0), num('oy', 0));
  hangar.start();
  await ready;
  console.log('[lab] legend', JSON.stringify(hangar.getLegend()));
  const after = params.get('then')?.split(',') ?? [];
  after.forEach((x, i) => { setTimeout(() => { if (['showcase', 'armor', 'xray', 'protection'].includes(x)) hangar.setMode(x as HangarMode); else hangar.show(x as VehicleId); }, 1500 * (i + 1)); });
  (params.get('wear')?.split(',') ?? []).forEach((x, i) => { const [foliage, decal] = x.split('.'); setTimeout(() => { hangar.setLook(cleanDress({ foliage, decal }, 'ground')); }, 1500 * (i + 1)); });
  if (params.has('remount')) {
    hangar.dispose();
    await new Promise((r) => setTimeout(r, 400));
    const again = new Hangar(c), t1 = performance.now();
    Object.assign(window, { hangar: again });
    again.onReady = (id) => { console.log(`[lab] ${id} back after ${(performance.now() - t1).toFixed(0)} ms`); };
    again.show((params.get('id') ?? 'tiger1') as VehicleId);
    again.start();
  }
  const [hx, hy] = (params.get('hover') ?? '').split(',').map(Number);
  if (hx && hy) setTimeout(() => { c.dispatchEvent(new PointerEvent('pointermove', { clientX: hx * innerWidth, clientY: hy * innerHeight, pointerId: 9 })); }, 400);
}
