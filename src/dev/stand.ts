import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { WebGLRenderer } from 'three';
import { App } from '../menu/App.tsx';
import { Game } from '../play/Game.ts';
import { store } from '../play/store.ts';
import { gpu } from '../view/xray/gpu.ts';
import type { GameMap } from '../world/map.ts';
import { Debug } from './debug/index.ts';
import { shelve, type Numbers } from './mapStore.ts';
import { virtualPointer } from './virtualPointer.ts';
import '../menu/styles/styles.css';

interface Page { game: Game; debug: Debug; ready: boolean; stand?: { close(): void }; standRenderer?: WebGLRenderer; standMap?: GameMap | null; mapsShelved?: boolean; }
const page = window as unknown as Page;

async function shelf(id: string, seed: number) {
  const url = `/@maps/${id}-${seed}`, r = await fetch(url), old = r.ok ? await r.arrayBuffer() : null, index: Record<string, [at: number, bytes: number]> = {}, parts: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  if (old) { const size = new DataView(old).getUint32(old.byteLength - 4, true); Object.assign(index, JSON.parse(new TextDecoder().decode(new Uint8Array(old, old.byteLength - 4 - size, size)))); }
  const bytes = (a: Numbers) => new Uint8Array(a.buffer as ArrayBuffer, a.byteOffset, a.byteLength);
  return {
    writing: !old,
    save(name: string, list: readonly Numbers[]) { for (const [i, a] of list.entries()) { index[`${name}${i}`] = [at, a.byteLength]; parts.push(bytes(a).slice()); at += a.byteLength; } },
    load(name: string, list: readonly Numbers[]) {
      for (const [i, a] of list.entries()) { const [from, size] = index[`${name}${i}`]; if (size !== a.byteLength) throw new Error(`the stored ${id} does not fit: ${name}${i}`); bytes(a).set(new Uint8Array(old!, from, size)); }
    },
    finish() {
      if (old) return;
      const text = new TextEncoder().encode(JSON.stringify(index)), size = new Uint8Array(new Uint32Array([text.length]).buffer);
      void fetch(url, { method: 'POST', body: new Blob([...parts, text, size]) }).catch(() => {});
    },
  };
}

function open(): void {
  const natives = { raf: window.requestAnimationFrame, caf: window.cancelAnimationFrame, now: Object.getOwnPropertyDescriptor(performance, 'now'), random: Math.random, idle: window.requestIdleCallback, add: EventTarget.prototype.addEventListener };
  const stage = document.querySelector<HTMLCanvasElement>('#stage')!, hud = document.querySelector<HTMLCanvasElement>('#hud')!, box = document.querySelector('#root')!, before = new Set(document.body.children), heard: Parameters<typeof natives.add>[] = [], ears: EventTarget[] = [];
  EventTarget.prototype.addEventListener = function (this: EventTarget | undefined, ...a: Parameters<typeof natives.add>) {
    const to = this ?? window;
    if (to === window || to === document || to === stage || to === hud) { ears.push(to); heard.push(a); }
    natives.add.apply(to, a);
  };
  let closed = false;
  window.requestIdleCallback = (f, o) => natives.idle.call(window, (d) => { if (!closed) f(d); }, o);
  virtualPointer();
  const game = page.game = new Game(stage, hud), inner = document.createElement('div'), root: Root = createRoot(inner);
  page.standRenderer = game.picture.renderer;
  inner.style.display = 'contents';
  box.replaceChildren(inner);
  // The menu would build its hangar behind the first order and leave it in the memory that is measured.
  store.set({ screen: 'loading' });
  root.render(createElement(App, { game }));
  page.debug = new Debug(game);
  page.stand = {
    close() {
      page.standMap = (game.session?.map as GameMap | undefined) ?? null;
      page.debug.clock.go();
      game.leave(false);
      root.unmount();
      closed = true;
      page.debug.clock.end();
      // three finds a compiled shader by a name the game gives it, not by its text: under the old name new code would draw with the old shader.
      for (const r of [game.picture.renderer, gpu()]) for (const p of r.info.programs ?? []) p.cacheKey = `before ${p.cacheKey}`;
      EventTarget.prototype.addEventListener = natives.add;
      for (const [i, [type, f, o]] of heard.entries()) ears[i].removeEventListener(type, f, o);
      for (const e of [...document.body.children]) if (!before.has(e)) e.remove();
      Object.assign(window, { requestAnimationFrame: natives.raf, cancelAnimationFrame: natives.caf, requestIdleCallback: natives.idle });
      if (natives.now) Object.defineProperty(performance, 'now', natives.now); else delete (performance as { now?: unknown }).now;
      Math.random = natives.random;
      page.ready = false;
    },
  };
  page.ready = true;
}

if (!page.mapsShelved) { await shelve(shelf); page.mapsShelved = true; }
open();
