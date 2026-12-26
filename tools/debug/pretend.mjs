export const BUTTONS = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15 };
/** Runs in the page: a controller that `gp` moves and `plug()` connects. */
export function pretendPad(id) {
  const gp = { id, index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), shakes: 0, vibrationActuator: { playEffect() { gp.shakes++; return Promise.resolve('complete'); }, reset: () => Promise.resolve('complete') } };
  window.gp = gp;
  navigator.getGamepads = () => [gp.connected ? gp : null];
  window.plug = () => { gp.connected = true; dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: gp })); };
}
/** Runs in the page before anything else: a controller as Chrome shows it, hidden until the first press and announced once. With `late` the page has to listen before a press counts, without it an early press takes the only event with it. */
export function shyPad(id, index, late) {
  const gp = { id, index, connected: true, mapping: 'standard', axes: [0.004, 0.004, 0.004, 0.004], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: () => Promise.resolve('complete'), reset: () => Promise.resolve('complete') } };
  let listens = !late, shown = false;
  const listen = window.addEventListener;
  window.addEventListener = function (type, ...rest) { if (type === 'gamepadconnected') listens = true; return listen.call(this ?? window, type, ...rest); };
  navigator.getGamepads = () => { listens = true; return [0, 1, 2, 3].map((i) => (shown && gp.connected && i === index ? gp : null)); };
  window.gp = gp;
  window.hold = (n, on) => {
    gp.buttons[n] = { pressed: on, value: on ? 1 : 0 };
    if (!on || shown || !listens) return;
    shown = true;
    dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: gp }));
  };
}
export const XBOX = 'Pretend (STANDARD GAMEPAD Vendor: 045e)', PLAYSTATION = 'Pretend DualSense (STANDARD GAMEPAD Vendor: 054c)';
/** Runs in the page before anything else: a graphics card without the packed pictures of PC cards. */
export function withoutS3tc() {
  const P = WebGL2RenderingContext.prototype, get = P.getExtension, all = P.getSupportedExtensions, no = /s3tc|bptc|rgtc/;
  P.getExtension = function (n) { return no.test(n) ? null : get.call(this, n); };
  P.getSupportedExtensions = function () { return all.call(this)?.filter((n) => !no.test(n)) ?? null; };
}
