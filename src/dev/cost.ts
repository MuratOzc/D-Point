import type * as THREE from 'three';

interface Timer { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number; }
export interface Cost { drawn: [number, number]; gpu: number[]; cpu: number[]; sim: number[]; without: { gpu: number[]; cpu: number[] } | null; draws: number; triangles: number; programs: number; }
interface Bench {
  renderer: THREE.WebGLRenderer;
  frames: number;
  hidden: object[];
  wall: () => number;
  warm: () => void;
  frame: () => void;
  simMs: () => number;
}
const BATCH = 6, WARM = 3;

function hide(o: object) {
  const key = 'enabled' in o ? 'enabled' : 'visible', was = (o as Record<string, unknown>)[key];
  Object.defineProperty(o, key, { get: () => false, set: () => {}, configurable: true });
  return () => { Object.defineProperty(o, key, { value: was, writable: true, enumerable: true, configurable: true }); };
}

export async function measure({ renderer, frames, hidden, wall, warm, frame, simMs }: Bench): Promise<Cost> {
  const gl = renderer.getContext() as WebGL2RenderingContext, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null, { info } = renderer, built = info.programs?.length ?? 0;
  if (!ext) throw new Error('this browser does not tell the time of the graphics card');
  const out: Cost = { drawn: [renderer.domElement.width, renderer.domElement.height], gpu: [], cpu: [], sim: [], without: hidden.length ? { gpu: [], cpu: [] } : null, draws: 0, triangles: 0, programs: 0 };
  const batch = async (gpu: number[], cpu: number[], sim: number[]) => {
    for (let i = 0; i < WARM; i++) warm();
    const asked: WebGLQuery[] = [];
    gl.getParameter(ext.GPU_DISJOINT_EXT);
    for (let i = 0; i < BATCH; i++) {
      const q = gl.createQuery(), s = simMs(), t = wall();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      frame();
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      cpu.push(wall() - t);
      sim.push(simMs() - s);
      asked.push(q);
    }
    gl.flush();
    while (!gl.getQueryParameter(asked.at(-1)!, gl.QUERY_RESULT_AVAILABLE)) {
      if (gl.isContextLost()) throw new Error('the graphics card has dropped the page');
      await new Promise((r) => { setTimeout(r, 1); });
    }
    const upset = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
    for (const q of asked) { if (!upset) gpu.push((gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6); gl.deleteQuery(q); }
  };
  const bare = async () => {
    const back = hidden.map(hide);
    try { await batch(out.without!.gpu, out.without!.cpu, []); } finally { for (const f of back) f(); }
  };
  for (let i = 0; i * BATCH < frames; i++) {
    if (out.without && i % 2) await bare();
    await batch(out.gpu, out.cpu, out.sim);
    if (out.without && !(i % 2)) await bare();
  }
  info.autoReset = false;
  info.reset();
  warm();
  Object.assign(out, { draws: info.render.calls, triangles: info.render.triangles, programs: (info.programs?.length ?? 0) - built });
  info.autoReset = true;
  return out;
}
