/** Runs in the page before anything else: `held()` then tells the bytes of the graphics memory by kind. */
export function tally() {
  const P = WebGL2RenderingContext.prototype, held = new Map(), bound = new Map();
  const texel = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x822e: 4, 0x822d: 2, 0x8229: 1, 0x822b: 2, 0x8230: 8, 0x822f: 4, 0x8c3a: 4, 0x8c3d: 4, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8cad: 8, 0x81a5: 2, 0x8236: 4, 0x8d70: 16, 0x8d7c: 4, 0x83f0: 0.5, 0x83f3: 1, 0x8c4c: 0.5, 0x8c4f: 1, 0x8dbb: 0.5, 0x8dbd: 1, 0x8e8c: 1, 0x8e8d: 1 };
  const size = (f) => texel[f] ?? 4, slots = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  const wrap = (name, f) => { const real = P[name]; P[name] = function (...a) { f.call(this, a); return real.apply(this, a); }; };
  let unit = 0;
  wrap('activeTexture', ([u]) => { unit = u; });
  wrap('bindTexture', ([t, o]) => { bound.set(`${unit}|${t}`, o); });
  wrap('bindBuffer', ([t, o]) => { bound.set(`b${t}`, o); });
  wrap('bindRenderbuffer', ([, o]) => { bound.set('r', o); });
  const put = (o, key, bytes) => { if (!o) return; let m = held.get(o); if (!m) held.set(o, (m = new Map())); m.set(key, bytes); };
  const tex = (t) => bound.get(`${unit}|${slots(t)}`);
  wrap('texStorage2D', ([t, n, f, w, h]) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i); put(tex(t), 'all', s * size(f) * (t === 0x8513 ? 6 : 1)); });
  wrap('texStorage3D', ([t, n, f, w, h, d]) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * (t === 0x806f ? Math.max(1, d >> i) : d); put(tex(t), 'all', s * size(f)); });
  wrap('texImage2D', (a) => { const pic = a.length < 9 ? a[5] : null, w = pic ? pic.width : a[3], h = pic ? pic.height : a[4]; put(tex(a[0]), `${a[0]}|${a[1]}`, w * h * size(a[2])); });
  wrap('texImage3D', (a) => { put(tex(a[0]), `${a[0]}|${a[1]}`, a[3] * a[4] * a[5] * size(a[2])); });
  wrap('compressedTexImage2D', (a) => { put(tex(a[0]), `${a[0]}|${a[1]}`, a[6]?.byteLength ?? 0); });
  wrap('bufferData', ([t, d]) => { put(bound.get(`b${t}`), 'all', typeof d === 'number' ? d : d?.byteLength ?? 0); });
  wrap('renderbufferStorage', ([, f, w, h]) => { put(bound.get('r'), 'all', w * h * size(f)); });
  wrap('renderbufferStorageMultisample', ([, n, f, w, h]) => { put(bound.get('r'), 'all', w * h * size(f) * Math.max(1, n)); });
  for (const n of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(n, ([o]) => { held.delete(o); });
  window.held = () => { const sum = { WebGLTexture: 0, WebGLBuffer: 0, WebGLRenderbuffer: 0 }; for (const [o, m] of held) for (const b of m.values()) sum[o.constructor.name] += b; return sum; };
}
