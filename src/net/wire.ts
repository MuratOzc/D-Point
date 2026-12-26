import type { Vector3 } from 'three';
import { clamp } from '../core/math.ts';

export const STAMP_HZ = 10_000, TIME_HZ = 10_000;
export const POS = 256, VEL = 32, ANG = 32767 / Math.PI;

export class ByteWriter {
  private buf = new Uint8Array(2048);
  private view = new DataView(this.buf.buffer);
  pos = 0;
  private need(n: number) {
    if (this.pos + n <= this.buf.length) return;
    const b = new Uint8Array(Math.max(this.buf.length * 2, this.pos + n));
    b.set(this.buf);
    this.buf = b;
    this.view = new DataView(b.buffer);
  }
  reset() { this.pos = 0; return this; }
  finish() { return this.buf.slice(0, this.pos); }
  bytes(b: Uint8Array) { this.need(b.length); this.buf.set(b, this.pos); this.pos += b.length; }
  u8(v: number) { this.need(1); this.view.setUint8(this.pos, clamp(Math.round(v), 0, 255)); this.pos += 1; }
  i8(v: number) { this.need(1); this.view.setInt8(this.pos, clamp(Math.round(v), -127, 127)); this.pos += 1; }
  u16(v: number) { this.need(2); this.view.setUint16(this.pos, clamp(Math.round(v), 0, 65535), true); this.pos += 2; }
  i16(v: number) { this.need(2); this.view.setInt16(this.pos, clamp(Math.round(v), -32767, 32767), true); this.pos += 2; }
  u24(v: number) { this.u16(v & 0xffff); this.u8((v >>> 16) & 0xff); }
  i24(v: number) { this.u24((clamp(Math.round(v), -8388607, 8388607) + 0x1000000) & 0xffffff); }
  u32(v: number) { this.need(4); this.view.setUint32(this.pos, v >>> 0, true); this.pos += 4; }
  varint(v: number) { for (; v > 127; v = Math.floor(v / 128)) this.u8((v % 128) | 128); this.u8(v); }
  f32(v: number) { this.need(4); this.view.setFloat32(this.pos, v, true); this.pos += 4; }
  time(s: number) { this.u32(Math.round(s * TIME_HZ)); }
  position(p: { x: number; y: number; z: number }) { this.i24(p.x * POS); this.i24(p.y * POS); this.i24(p.z * POS); }
  velocity(p: { x: number; y: number; z: number }, scale = VEL) { this.i16(p.x * scale); this.i16(p.y * scale); this.i16(p.z * scale); }
  dir8(x: number, y: number, z: number) { this.i8(x * 127); this.i8(y * 127); this.i8(z * 127); }
  private held = 0;
  private holds = 0;
  bits(v: number, n: number) {
    this.held |= (v & ((1 << n) - 1)) << this.holds;
    this.holds += n;
    for (; this.holds > 7; this.holds -= 8) { this.need(1); this.buf[this.pos++] = this.held; this.held >>>= 8; }
  }
  align() { if (this.holds) this.bits(0, 8 - this.holds); }
  change(v: number, usual: number) {
    const x = (v < 0 ? -2 * v - 1 : 2 * v) + (1 << usual), n = 31 - Math.clz32(x), more = n - usual;
    this.bits((1 << more) - 1, more + 1);
    this.bits(x, n);
  }
}

export class ByteReader {
  private readonly view: DataView;
  pos = 0;
  constructor(b: ArrayBuffer | Uint8Array) { this.view = b instanceof Uint8Array ? new DataView(b.buffer, b.byteOffset, b.byteLength) : new DataView(b); }
  get left(): number { return this.view.byteLength - this.pos; }
  u8() { const v = this.view.getUint8(this.pos); this.pos += 1; return v; }
  i8() { const v = this.view.getInt8(this.pos); this.pos += 1; return v; }
  u16() { const v = this.view.getUint16(this.pos, true); this.pos += 2; return v; }
  i16() { const v = this.view.getInt16(this.pos, true); this.pos += 2; return v; }
  u24() { return this.u16() | (this.u8() << 16); }
  i24() { return (this.u24() << 8) >> 8; }
  u32() { const v = this.view.getUint32(this.pos, true); this.pos += 4; return v; }
  varint() {
    let v = 0;
    for (let k = 1; k <= 2 ** 28; k *= 128) { const b = this.u8(); v += (b & 127) * k; if (b < 128) return v; }
    throw new RangeError('number too long');
  }
  f32() { const v = this.view.getFloat32(this.pos, true); this.pos += 4; return v; }
  time() { return this.u32() / TIME_HZ; }
  position(out: Vector3) { const x = this.i24(), y = this.i24(), z = this.i24(); return out.set(x / POS, y / POS, z / POS); }
  velocity(out: Vector3, scale = VEL) { const x = this.i16(), y = this.i16(), z = this.i16(); return out.set(x / scale, y / scale, z / scale); }
  dir8(): [number, number, number] {
    const x = this.i8(), y = this.i8(), z = this.i8(), l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }
  private held = 0;
  private holds = 0;
  bits(n: number) {
    for (; this.holds < n; this.holds += 8) this.held |= this.u8() << this.holds;
    const v = this.held & ((1 << n) - 1);
    this.held >>>= n;
    this.holds -= n;
    return v;
  }
  align() { this.held = this.holds = 0; }
  change(usual: number) {
    let n = usual;
    while (this.bits(1)) if (++n > 24) throw new RangeError('number too long');
    const x = ((1 << n) | this.bits(n)) - (1 << usual);
    return x & 1 ? -(x + 1) / 2 : x / 2;
  }
}
