import { AudioEngine } from '../../../sound/index.ts';
import type { Bench } from '../main.ts';
import { SoundStage } from './audio/soundStage.ts';
import type { Scene } from './audio/scene.ts';
import { VEHICLES } from './audio/vehicles.ts';
import { SHOTS } from './audio/shots.ts';
import { CONTACTS } from './audio/contacts.ts';
import { AIRCRAFT } from './audio/aircraft.ts';
import { PLACES } from './audio/places.ts';
import { INTERFACE } from './audio/interface.ts';
import { BATTLES } from './audio/battles.ts';

const RATE = 48000, STEP = 1 / 60;
const SCENES: Record<string, Scene> = { ...VEHICLES, ...SHOTS, ...CONTACTS, ...AIRCRAFT, ...PLACES, ...INTERFACE, ...BATTLES };

interface Rendered { rate: number; left: string; right: string; peakVoices: number; peakLoops: number; stats: ReturnType<AudioEngine['stats']>; ms: number; }
const b64 = (f: Float32Array) => {
  const u = new Uint8Array(Int16Array.from(f, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767)).buffer);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
async function render(name: string): Promise<Rendered> {
  const sc = SCENES[name];
  const ctx = new OfflineAudioContext(2, Math.ceil(sc.sec * RATE), RATE), audio = new AudioEngine(ctx);
  if (sc.volumes) audio.setVolumes(sc.volumes);
  await audio.load(sc.map ?? 'valley', sc.era);
  const s = new SoundStage(audio, sc.weather ?? 'golden', sc.era, sc.map);
  sc.build(s);
  let peakVoices = 0, peakLoops = 0, ms = 0;
  const tick = () => {
    const t0 = performance.now();
    s.step(STEP);
    ms += performance.now() - t0;
    const st = audio.stats();
    peakVoices = Math.max(peakVoices, st.voices);
    peakLoops = Math.max(peakLoops, st.loops);
  };
  tick();
  for (let i = 1; i * STEP < sc.sec - 0.01; i++) void ctx.suspend(i * STEP).then(() => { tick(); void ctx.resume(); });
  const out = await ctx.startRendering(), stats = audio.stats();
  audio.dispose();
  return { rate: RATE, left: b64(out.getChannelData(0)), right: b64(out.getChannelData(1)), peakVoices, peakLoops, stats, ms: ms / (sc.sec / STEP) };
}

export default function run({ onFrame, params }: Bench): void {
  Object.assign(window, { sceneSeconds: Object.fromEntries(Object.entries(SCENES).map(([k, v]) => [k, v.sec])), renderScene: render });
  params.set('norender', '1');
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#15181b;color:#d8d4c8;font:14px system-ui;padding:20px;display:flex;flex-wrap:wrap;gap:8px;align-content:flex-start';
  const note = document.createElement('p');
  note.style.cssText = 'width:100%;margin:0 0 8px';
  box.append(note);
  let audio: AudioEngine | null = null, live: SoundStage | null = null, until = 0;
  for (const [name, sc] of Object.entries(SCENES)) {
    const b = document.createElement('button');
    b.textContent = name.replaceAll('_', ' ');
    b.style.cssText = 'padding:8px 14px;background:#262b2f;color:inherit;border:1px solid #444;cursor:pointer';
    b.onclick = async () => {
      audio ??= new AudioEngine();
      audio.resume();
      await audio.load(sc.map ?? 'valley', sc.era);
      audio.setVolumes(sc.volumes ?? { master: 0.45, engines: 0.5, combat: 0.8, ui: 0.6 });
      live = new SoundStage(audio, sc.weather ?? 'golden', sc.era, sc.map);
      sc.build(live);
      until = sc.sec;
    };
    box.append(b);
  }
  document.body.append(box);
  onFrame((dt) => {
    if (live && live.t < until) live.step(dt); else live = null;
    const st = audio?.stats();
    note.textContent = st ? `${st.voices} voices, ${st.loops} loops, ${st.waiting} on the way, ${st.dropped} dropped, ${st.stolen} stolen` : 'Pick a scene';
  });
}
