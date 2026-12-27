import '../../view/vehicles/made/make.ts';
import * as THREE from 'three';

export interface Bench { canvas: HTMLCanvasElement; renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; params: URLSearchParams; onFrame(f: (dt: number, t: number) => void): void; }
const benches = import.meta.glob<{ default: (b: Bench) => void | Promise<void> }>('./benches/*.ts');
const params = new URLSearchParams(location.search);
addEventListener('unhandledrejection', () => { (window as unknown as { ready: boolean }).ready = true; });
const canvas = document.querySelector<HTMLCanvasElement>('#c')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: params.has('cut'), preserveDrawingBuffer: params.has('cut') });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setSize(innerWidth, innerHeight, false);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 30000);
const frames: ((dt: number, t: number) => void)[] = [];
const load = benches[`./benches/${params.get('bench') ?? 'vehicle'}.ts`];
if (!load) throw new Error('no such bench');
await (await load()).default({ canvas, renderer, scene, camera, params, onFrame: (f) => { frames.push(f); } });
let last = performance.now(), n = 0;
renderer.setAnimationLoop((now) => {
  const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
  last = now;
  for (const f of frames) f(dt, now / 1000);
  if (!params.has('norender')) renderer.render(scene, camera);
  if (++n === 3) (window as unknown as { ready: boolean }).ready = true;
});
