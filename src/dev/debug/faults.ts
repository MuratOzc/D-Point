import * as THREE from 'three';
import { store } from '../../play/store.ts';
import { type Opts, type Orders, n1, need, num } from './args.ts';
import { flickers, outside, pops, patchFaults, shared, textFaults, type Edges, type Shown } from './boxes.ts';
import { nameOf } from './names.ts';
import { owners } from './owners.ts';
import type { Places } from './places.ts';
import type { Held } from './held.ts';
import type { Read } from './read.ts';

const FINGER = 40, TINY = 10, WIDE = 960, HIGH = 540, SMALL = [480, 270] as const, PRESS = 'button:not(:disabled), label:has(input), select, a[href]';
const rowsOf = (e: Element): DOMRect[] => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; };
const solid = (e: Element) => { const [, a = '1'] = /^rgba\(.*,\s*([\d.]+)\)$/.exec(getComputedStyle(e).backgroundColor) ?? []; return Number(a) > 0.6; };
const scroller = (e: Element): Element | null => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflow) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return p; return null; };
function insets(): Edges {
  const probe = document.createElement('i');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  const s = getComputedStyle(probe), px = (v: string) => parseFloat(v) || 0, all = { left: px(s.paddingLeft), top: px(s.paddingTop), right: innerWidth - px(s.paddingRight), bottom: innerHeight - px(s.paddingBottom) };
  probe.remove();
  return all;
}

/** Finds by itself what is wrong with the present picture: one line for each thing. */
export class Faults {
  private readonly held: Held;
  private readonly read: Read;
  private readonly places: Places;

  constructor(held: Held, read: Read, places: Places) { this.held = held; this.read = read; this.places = places; }

  private page(): string[] {
    const small: string[] = [], pairs = new Set<string>(), root = document.querySelector('#root'), out: string[] = [], texts: { e: Element; at: Shown }[] = [], screen: Edges = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }, safe = insets(), touch = navigator.maxTouchPoints > 0;
    if (!root) return out;
    for (const e of root.querySelectorAll('*')) {
      const press = e.matches(PRESS), own = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
      if ((!press && !own) || e.closest('svg, .sr') || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const r = e.getBoundingClientRect(), list = scroller(e), box = { x: r.left, y: r.top, w: r.width, h: r.height };
      if (r.width < 2 || r.height < 2) continue;
      if (press && touch && (Math.round(r.width) < FINGER || Math.round(r.height) < FINGER)) small.push(`${nameOf(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (!list && outside(box, press ? safe : screen)) out.push(`${outside(box, screen) ? 'outside the screen' : 'under the notch or the bar'}: ${nameOf(e)} at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      if (own) {
        const s = getComputedStyle(e);
        if (parseFloat(s.fontSize) < TINY) out.push(`tiny text of ${n1(parseFloat(s.fontSize))} px: ${nameOf(e)}`);
        if (s.display !== 'inline' && /hidden|clip/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 2) out.push(`text cut off: ${nameOf(e)}`);
        for (const t of rowsOf(e)) if (t.width > 1 && t.top >= 0 && t.bottom <= innerHeight) texts.push({ e, at: { text: nameOf(e), size: 0, x: t.left, y: t.top + t.height * 0.2, w: t.width, h: t.height * 0.6 } });
      }
      if (press && !list) {
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (top && !e.contains(top) && !top.contains(e)) out.push(`covered: ${nameOf(e)} by ${nameOf(top)}`);
      }
    }
    for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) {
      if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e) || shared(a.at, b.at) < 0.15 * Math.min(a.at.w * a.at.h, b.at.w * b.at.h)) continue;
      const x = (Math.max(a.at.x, b.at.x) + Math.min(a.at.x + a.at.w, b.at.x + b.at.w)) / 2, y = (Math.max(a.at.y, b.at.y) + Math.min(a.at.y + a.at.h, b.at.y + b.at.h)) / 2, pile = document.elementsFromPoint(x, y), at = [pile.indexOf(a.e), pile.indexOf(b.e)];
      const pair = [a.e, b.e].map((x) => nameOf(x.closest(PRESS) ?? x.closest('span') ?? x)).join(' and ');
      if (pairs.has(pair) || a.e.parentElement === b.e.parentElement && a.e.parentElement!.matches(PRESS)) continue;
      if (Math.min(...at) >= 0 && !pile.slice(Math.min(...at), Math.max(...at)).some(solid)) { pairs.add(pair); out.push(`texts over each other: ${pair} at ${Math.round(x)},${Math.round(y)}`); }
    }
    if (small.length) out.push(`${small.length} small for a finger, under ${FINGER} px: ${small.slice(0, 4).join(', ')}${small.length > 4 ? ' ...' : ''}`);
    if (document.documentElement.scrollHeight > innerHeight + 1) out.push('the page scrolls');
    return out;
  }
  private pixels(w: number, h: number): Uint8ClampedArray {
    const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!;
    this.held.step(0);
    c.imageSmoothingEnabled = false;
    c.drawImage(this.held.game.picture.renderer.domElement, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  }
  private scene(): string[] {
    const out = new Set<string>(), { scene } = this.held.game.battle.stage!, p = new THREE.Vector3();
    scene.traverseVisible((o) => {
      if (!Number.isFinite(p.setFromMatrixPosition(o.matrixWorld).lengthSq())) out.add(`${o.name || o.type} stands at a place that is no number`);
      for (const m of [(o as THREE.Mesh).material].flat()) if (m) for (const [k, t] of Object.entries(m)) if (t instanceof THREE.Texture && t.isTexture && t.version > 0 && t.image instanceof HTMLImageElement && t.image.complete && !t.image.naturalWidth) out.add(`${m.name || m.type}: the picture ${k} did not load`);
    });
    return [...out];
  }
  list(shown = true): string[] {
    const { screen } = store.get(), stage = this.held.game.battle.stage, clean = (l: string[]) => [...new Set(l)];
    return clean([...(stage && this.held.clock.held && !store.get().rehearsal ? [...patchFaults(this.pixels(WIDE, HIGH), WIDE, HIGH), ...this.scene()] : []), ...(shown && screen !== 'loading' ? [...this.page(), ...textFaults(this.read.drawn(), { left: 0, top: 0, right: innerWidth, bottom: innerHeight })] : [])]);
  }
  private light(w: number, h: number): Uint8ClampedArray {
    const c = this.pixels(w, h), light = new Uint8ClampedArray(w * h);
    for (let k = 0; k < light.length; k++) light[k] = c[k * 4]! * 0.2126 + c[k * 4 + 1]! * 0.7152 + c[k * 4 + 2]! * 0.0722;
    return light;
  }
  /** The camera flies from one spot to another in small steps; what changes in a single one of them popped in or out. */
  private async popping([from = '', to = '']: string[], o: Opts): Promise<object> {
    const a = this.places.spot(from), b = this.places.spot(need(to || null, 'popping <spot> <spot> [look=<spot> n=120]')), at = o.look ? this.places.spot(o.look) : b.clone().addScaledVector(b.clone().sub(a).setY(0).normalize(), 400), n = Math.max(8, num(o.n, 120)), eye = a.clone(), all: Uint8ClampedArray[] = [], [w, h] = SMALL;
    const { film } = this.held;
    this.held.film = (c) => { c.position.copy(eye); c.lookAt(at); };
    this.held.fresh = true;
    await this.held.picture();
    for (let i = 0; i < n; i++) { eye.lerpVectors(a, b, i / (n - 1)); this.held.step(); all.push(this.light(w, h)); if (i % 10 === 9) await new Promise((r) => { setTimeout(r); }); }
    this.held.film = film;
    const each = pops(all), usual = [...each].sort((x, y) => x - y)[each.length >> 1]!, jumps = each.map((share, k) => ({ share, k })).filter((x) => x.share > Math.max(0.002, usual * 3)).sort((x, y) => y.share - x.share);
    return { steps: n, stepM: n1(a.distanceTo(b) / (n - 1)), usual: `${(usual * 100).toFixed(2)} % of the picture in a step`, pops: jumps.length ? jumps.slice(0, 4).map(({ share, k }) => `${(share * 100).toFixed(2)} % at ${eye.lerpVectors(a, b, (k + 2) / (n - 1)).toArray().map(Math.round).join()}`) : 'none' };
  }
  /** The battle runs on, the camera stands: what turns bright and dark in turn is no movement but flicker. */
  private async flicker(o: Opts): Promise<object> {
    const [w, h] = SMALL, n = Math.max(6, Math.round(num(o.s, 1) * 60)), all: Uint8ClampedArray[] = [];
    void this.held.solo;
    await this.held.picture();
    for (let i = 0; i < n; i++) {
      this.held.still = false;
      try { this.held.step(); } finally { this.held.still = true; }
      all.push(this.light(w, h));
      if (i % 10 === 9) await new Promise((r) => { setTimeout(r); });
    }
    this.held.solo['smoother']?.restore();
    const { share, worst } = flickers(all, w);
    return { frames: n, flickers: `${(share * 100).toFixed(3)} % of the picture`, ...(worst && { worst: `${Math.round((worst.x / w) * 100)}%,${Math.round((worst.y / h) * 100)}%, ${worst.times} times` }) };
  }
  readonly orders: Orders = {
    check: { opts: '', run: async () => { await (store.get().screen === 'battle' ? this.held.picture() : this.held.settle()); const l = this.list(); return l.length ? `${l.length} found\n${l.map((x) => `         ${x}`).join('\n')}` : 'nothing found'; } },
    popping: { opts: 'look n', run: (args, o) => this.popping(args, o) },
    owners: { opts: 'n', run: async () => { await this.held.picture(); return owners(this.held); } },
    flicker: { opts: 's', run: (_, o) => this.flicker(o) },
  };
}
