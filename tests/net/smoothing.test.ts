import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SenderClock } from '../../src/net/clock.ts';
import { STAMP_HZ } from '../../src/net/wire.ts';
import { newPose } from '../../src/net/protocol.ts';
import { Track } from '../../src/net/track.ts';

describe('interpolation', () => {
  const at = (x: number, v = 0) => { const p = newPose(); p.pos.x = x; p.vel.x = v; return p; };
  test('a teleport snaps instead of flying across the map', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0));
    t.push(1.033, at(3000));
    t.sample(1.016, 0.016, out);
    assert.equal(out.pos.x, 3000);
  });
  test('a late sample does not snap a vehicle that was being extrapolated', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0, 100));
    for (let s = 1; s < 1.1; s += 0.01) t.sample(s, 0.01, out);
    const last = out.pos.x;
    t.push(1.2, at(16, 80));
    t.sample(1.1, 0.01, out);
    assert.ok(Math.abs(out.pos.x - last - 0.9) < 0.6, `moved ${(out.pos.x - last).toFixed(2)} m in 10 ms`);
  });
  test('a long silence holds position, then moves', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0));
    t.push(5, at(0.5, 5));
    t.sample(4, 0.016, out);
    assert.equal(out.pos.x, 0);
  });
  test('a moving vehicle rolls on through a hole in the line, never backwards', () => {
    for (const hole of [0.28, 0.4, 0.6]) {
      const t = new Track(), out = newPose(), steps: number[] = [];
      let sent = 0, was = 0;
      for (let r = 0; r < 4; r += 0.016) {
        for (; sent <= r + 0.15; sent += 1 / 30) {
          if (sent > 2 && sent < 2 + hole) { if (r + 0.15 < 2 + hole) break; continue; }
          t.push(sent, at(sent * 10, 10));
        }
        t.sample(r, 0.016, out);
        if (r > 1) steps.push(out.pos.x - was);
        was = out.pos.x;
      }
      assert.ok(Math.min(...steps) > -0.001, `${hole} s: back by ${(-100 * Math.min(...steps)).toFixed(0)} cm`);
      assert.ok(Math.max(...steps) < 0.2 + 1.6 * Math.max(0, hole - 0.4), `${hole} s: a jump of ${(100 * Math.max(...steps)).toFixed(0)} cm`);
    }
  });
  test('extrapolation is capped and recovery is smooth', () => {
    const t = new Track(), out = newPose();
    t.push(1, at(0, 10));
    t.push(1.033, at(0.33, 10));
    let last = 0;
    for (let s = 1.02; s < 2; s += 0.016) { t.sample(s, 0.016, out); last = out.pos.x; }
    assert.ok(last < 0.33 + 10 * 0.26);
    t.push(2, at(4, 10));
    t.push(2.033, at(4.33, 10));
    t.sample(2.01, 0.016, out);
    assert.ok(Math.abs(out.pos.x - last) < 0.8, `jumped ${out.pos.x - last} m`);
  });
});

describe('sender clock', () => {
  test('poses keep the rhythm they were made in, whatever the line does to them', () => {
    const c = new SenderClock(), step = 1 / 30, spans: number[] = [];
    let due = 0, last = 0;
    for (let i = 0; i < 900; i++) {
      due = Math.max(due, i * step + 0.04 + Math.random() * 0.04);
      const t = c.time((i * step + 500) * STAMP_HZ, due);
      if (i > 120) { spans.push(t - last); assert.ok(t <= due + 0.002); }
      last = t;
    }
    assert.ok(spans.every((s) => Math.abs(s - step) < 0.001), `spacing ${Math.min(...spans)} to ${Math.max(...spans)}`);
  });
  test('it survives a wrapped stamp and a long silence', () => {
    const c = new SenderClock(), wrap = 0xffffff / STAMP_HZ;
    c.time((wrap - 0.02) * STAMP_HZ, 10);
    assert.ok(Math.abs(c.time((wrap + 0.02) * STAMP_HZ, 10.04) - 10.04) < 0.002);
    assert.equal(c.time(5 * STAMP_HZ, 60), 60);
  });
});
