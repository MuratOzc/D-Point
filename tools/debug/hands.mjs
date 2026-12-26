import { BUTTONS, PLAYSTATION, XBOX, pretendPad } from './pretend.mjs';

export const SCREENS = {
  phone: { size: [844, 390], dpr: 2, touch: true, notch: [47, 0, 47, 21] }, android: { size: [915, 412], dpr: 2, touch: true, notch: [32, 0, 0, 0] }, small: { size: [667, 375], dpr: 2, touch: true, notch: [0, 0, 0, 0] },
  upright: { size: [390, 844], dpr: 2, touch: true, notch: [0, 47, 0, 34] }, tablet: { size: [1180, 820], dpr: 2, touch: true, notch: [0, 0, 0, 20] },
  laptop: { size: [1366, 768], dpr: 1, touch: false, notch: [0, 0, 0, 0] }, desktop: { size: [1600, 900], dpr: 1, touch: false, notch: [0, 0, 0, 0] }, full: { size: [1920, 1080], dpr: 1, touch: false, notch: [0, 0, 0, 0] },
};
const number = (text, what) => { const x = Number(text); if (text === undefined || text === '' || !Number.isFinite(x)) throw new Error(`"${text}" is no ${what}`); return x; };
export function screenOf(name, o = {}) {
  const base = SCREENS[name], free = /^(\d+)x(\d+)$/.exec(name ?? '');
  if (!base && !free) throw new Error(`no screen "${name}", only ${Object.keys(SCREENS).join(' ')} or 844x390`);
  const s = base ?? { size: [Number(free[1]), Number(free[2])], dpr: 1, touch: false, notch: [0, 0, 0, 0] }, notch = o.notch ? o.notch.split(',').map((x) => number(x, 'notch=left,top,right,bottom')) : s.notch;
  if (notch.length !== 4) throw new Error('notch=left,top,right,bottom');
  return { size: s.size, dpr: o.dpr ? number(o.dpr, 'dpr') : s.dpr, touch: o.touch === undefined ? s.touch : o.touch !== '0', notch };
}

/** Fingers, keys, mouse and a pretend controller, sent through the browser as real ones are. */
export class Hands {
  constructor(side) { this.side = side; this.fingers = new Map(); }
  get page() { return this.side.page; }
  async cdp() { return this.side.cdp ??= await this.page.createCDPSession(); }
  async screen({ size: [width, height], dpr, touch, notch: [left, top, right, bottom] }) {
    const c = await this.cdp();
    this.fingers.clear();
    await this.page.setViewport({ width, height, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch });
    await c.send('Emulation.setSafeAreaInsetsOverride', { insets: { left, leftMax: left, top, topMax: top, right, rightMax: right, bottom, bottomMax: bottom } });
  }
  beat(ticks) { return this.page.evaluate((n) => window.debug.beat(n), ticks); }
  /** Where a place is on the screen: x,y in pixels or percent, a touch button of the game, or words on something. */
  async spot(text) {
    const m = /^(-?[\d.]+)(%?),(-?[\d.]+)(%?)$/.exec(text ?? ''), { width, height } = this.page.viewport();
    if (m) return [Number(m[1]) * (m[2] ? width / 100 : 1), Number(m[3]) * (m[4] ? height / 100 : 1)];
    return this.page.evaluate((t) => window.debug.where(t), text ?? '');
  }
  async send(type) { await (await this.cdp()).send('Input.dispatchTouchEvent', { type, touchPoints: [...this.fingers].map(([id, [x, y]]) => ({ id, x, y })) }); }
  async lift(ids) { for (const id of ids) { this.fingers.delete(id); await this.send('touchEnd'); } }

  async touch(how, w, o) {
    if (!this.page.viewport().hasTouch) throw new Error('this screen has no touch: order "screen phone" or "screen tablet" first');
    const pairs = [], hold = o.hold === undefined ? 0.05 : number(o.hold, 'hold=<seconds>');
    if (how === 'down' || how === 'move') {
      for (let i = 0; i < w.length; i += 2) pairs.push([number(w[i], 'number of a finger'), await this.spot(w[i + 1])]);
      if (!pairs.length) throw new Error(`touch ${how} <finger> <place> ...`);
      for (const [id] of pairs) if (this.fingers.has(id) !== (how === 'move')) throw new Error(how === 'move' ? `finger ${id} is not down` : `finger ${id} is down already`);
      if (how === 'down') for (const [id, at] of pairs) { this.fingers.set(id, at); await this.send('touchStart'); }
      else {
        const n = number(o.steps ?? 8, 'steps'), from = new Map(this.fingers);
        for (let i = 1; i <= n; i++) { for (const [id, to] of pairs) this.fingers.set(id, from.get(id).map((x, k) => x + ((to[k] - x) * i) / n)); await this.send('touchMove'); await this.beat(1); }
      }
      await this.beat(1);
      return { down: Object.fromEntries([...this.fingers].map(([id, at]) => [id, at.map(Math.round)])) };
    }
    if (how === 'up') { const ids = w.length ? w.map(Number) : [...this.fingers.keys()], odd = ids.find((id) => !this.fingers.has(id)); if (odd !== undefined) throw new Error(`finger ${odd} is not down`); await this.lift(ids); await this.beat(1); return { down: [...this.fingers.keys()] }; }
    if (how !== 'tap' && how !== 'drag') throw new Error('touch down|move|up|tap|drag');
    const id = 9, at = await this.spot(how === 'tap' ? w.join(' ') : w[0]), on = await this.under(at);
    this.fingers.set(id, at);
    await this.send('touchStart');
    try {
      await this.beat(Math.max(1, Math.round(hold * 60)));
      if (how === 'drag') { const to = await this.spot(w[1]); for (let i = 1; i <= 10; i++) { this.fingers.set(id, at.map((x, k) => x + ((to[k] - x) * i) / 10)); await this.send('touchMove'); await this.beat(1); } }
    } finally { await this.lift([id]); }
    await this.beat(2);
    return { at: at.map(Math.round), on };
  }
  under(at) { return this.page.evaluate(([x, y]) => window.debug.under(x, y), at); }

  async pad(w, o) {
    const how = ['down', 'up', 'stick', 'plug', 'out'].includes(w[0]) ? w.shift() : 'press', known = (b) => { const k = Object.keys(BUTTONS).find((x) => x.toLowerCase() === b.toLowerCase()); if (!k) throw new Error(`no button "${b}", only ${Object.keys(BUTTONS).join(' ')}`); return BUTTONS[k]; };
    if (how === 'out') { await this.page.evaluate(() => { if (window.gp) window.gp.connected = false; }); await this.beat(3); return this.felt(); }
    const id = o.kind === 'ps' ? PLAYSTATION : XBOX, stood = await this.page.evaluate((k) => (k && window.gp?.id !== k ? false : !!window.gp?.connected && window.padOf === window.game), o.kind ? id : '');
    if (!stood) { if (!(await this.page.evaluate((k) => !!window.gp && (!k || window.gp.id === k), o.kind ? id : ''))) await this.page.evaluate(pretendPad, id); await this.page.evaluate(() => { window.plug(); window.padOf = window.game; }); await this.beat(2); }
    const set = (n, on) => this.page.evaluate((n, on) => { window.gp.buttons[n] = { pressed: on, value: on ? 1 : 0 }; }, n, on), hold = o.hold === undefined ? 3 : Math.max(1, Math.round(number(o.hold, 'hold=<seconds>') * 60));
    if (how === 'stick') {
      const from = { left: 0, right: 2 }[w[0]], to = w[1]?.split(',').map((x) => number(x, 'way of a stick like 0,-1'));
      if (from === undefined || to?.length !== 2) throw new Error('pad stick left|right <x>,<y> [hold=<s>]   (-1 to 1, up is -1)');
      const lean = (v) => this.page.evaluate((i, v) => { window.gp.axes[i] = v[0]; window.gp.axes[i + 1] = v[1]; }, from, v);
      await lean(to);
      await this.beat(hold);
      if (o.hold !== undefined) { const felt = await this.felt(); await lean([0, 0]); await this.beat(3); return felt; }
    } else for (const n of w.map(known)) {
      if (how !== 'up') { await set(n, true); await this.beat(hold); }
      if (how !== 'down') { await set(n, false); await this.beat(3); }
    }
    return this.felt();
  }
  felt() { return this.page.evaluate(() => window.debug.felt()); }

  async key(w, o) {
    if (!w.length) throw new Error('key <Tab|Enter|KeyW|...> ... [hold=<s>]');
    for (const k of w) { await this.page.keyboard.down(k); await this.beat(o.hold === undefined ? 3 : Math.max(1, Math.round(number(o.hold, 'hold=<seconds>') * 60))); await this.page.keyboard.up(k); await this.beat(2); }
    return this.felt();
  }
  async type(text) { await this.page.keyboard.type(text); await this.beat(2); return this.felt(); }
  async pointer(how, text, o) {
    const at = await this.spot(text), on = await this.under(at), { mouse } = this.page;
    await mouse.move(...at);
    if (how === 'press') { await mouse.down({ button: o.button ?? 'left' }); await this.beat(3); await mouse.up({ button: o.button ?? 'left' }); }
    if (how === 'wheel') await mouse.wheel({ deltaY: number(o.by ?? 100, 'by=<pixels>') });
    await this.beat(3);
    return { at: at.map(Math.round), on };
  }
}
