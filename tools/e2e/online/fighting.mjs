import { check, cm, dist, field, motion, note, order, poll, sleep } from '../kit.mjs';

const STEPS_A_SECOND = 60;

export async function shoot(match) {
  const { step, all, a, shooter, victim, wing } = match;
  await step('aim and shoot with real shells', async () => {
    await all((p) => p.hold());
    const spot = await field(shooter, 160);
    if (!spot) throw new Error('no clear field of fire');
    await order(match.lobbyId, { player: shooter.name, at: [...spot.a, spot.yaw] });
    await order(match.lobbyId, { player: victim.name, at: [...spot.b, spot.yaw + Math.PI / 2] });
    await sleep(1500);
    await all((p) => p.clear());
    const vs = (await victim.state()).vehicle, before = await shooter.state();
    for (let i = 0; i < 3; i++) await shooter.page.keyboard.press('PageUp');
    await shooter.eval((id) => { window.qa.target = id; }, vs.id);
    await poll('the gun on target', () => shooter.eval(() => window.qa.on && window.qa.aimErr < 4), 25_000);
    await sleep(300);
    await shooter.shot('05-aim-chase');
    await shooter.eval(() => { window.qa.fire = true; });
    const first = await poll('the first hit report', async () => (await shooter.events('hit')).find((e) => e.victim === vs.id), 40_000, 30);
    await sleep(900);
    await shooter.shot('06-hit-inset');
    check('hit report reaches the shooter', first.plates + first.parts > 0, JSON.stringify(first));
    check('x-ray inset opens on the shooter', await shooter.eval(() => { const h = window.game.hits.canvas; if (!h.classList.contains('on')) return false; const x = h.getContext('2d').getImageData(0, 0, h.width, h.height).data, seen = new Set(); for (let i = 0; i < x.length; i += 404) seen.add(`${x[i] >> 4},${x[i + 1] >> 4},${x[i + 2] >> 4}`); return seen.size > 6; }));
    await poll('the kill', async () => (await shooter.events('kill')).find((e) => e.victim === vs.id), 120_000, 30);
    await shooter.eval(() => { window.qa.fire = false; window.game.input.held.delete('Mouse0'); });
    await sleep(700);
    await shooter.shot('07-kill');
    const after = await shooter.state(), shown = (await shooter.events('shot')).filter((e) => e.vehicle === after.vehicle.id).length, used = before.vehicle.weapons[0].ammo - after.vehicle.weapons[0].ammo;
    check('every shot is shown once on the shooter', shown === used, `${shown} shown, ${used} rounds used`);
    for (const p of [victim, wing]) { const n = (await p.events('shot')).filter((e) => e.vehicle === after.vehicle.id).length; check(`${p.name} sees the same shots`, n === shown, `${n}`); }
    check('the victim gets the hit report too', (await victim.events('hit')).some((e) => e.victim === vs.id));
    const w = after.vehicle.weapons[0];
    note('reload after the shot', `${w.reload.toFixed(1)} of ${w.total.toFixed(1)} s`);
    check('kill and score on every screen', (await all((p) => p.state())).every((s) => { const k = s.players.find((x) => x.name === shooter.name); return k.kills === 1 && k.score > 0; }));
    check('the losing side paid tickets', (await a.state()).tickets[(await victim.state()).team] < 1000);
  });
}

export async function reloadGun(match) {
  const { step, shooter, wing } = match;
  await step('reload timing agrees with the server', async () => {
    await Promise.all([shooter, wing].map((p) => p.clear()));
    const v = (await shooter.state()).vehicle, total = v.weapons[0].total;
    await poll('a loaded gun', async () => (await shooter.state()).vehicle.weapons[0].reload === 0, 30_000);
    await shooter.eval(() => {
      const { predictor } = window.game.session.own, tick = predictor.tick.bind(predictor), count = window.qa.gun = { steps: 0, fired: [] };
      predictor.tick = (...a) => { const r = tick(...a); count.steps++; if (r.events.some((e) => e.t === 'shot' && e.weapon === 0)) count.fired.push(count.steps); return r; };
      window.qa.target = null;
      window.game.input.held.add('Mouse0');
    });
    await poll('two reloads', () => shooter.eval((n) => window.qa.gun.steps >= n, (total * 2 + 1.5) * STEPS_A_SECOND), 60_000);
    const fired = await shooter.eval(() => { window.game.input.held.delete('Mouse0'); delete window.game.session.own.predictor.tick; return window.qa.gun.fired; }), waits = fired.slice(1).map((n, i) => (n - fired[i]) / STEPS_A_SECOND);
    const shots = (await shooter.events('shot')).filter((e) => e.weapon === 0 && e.vehicle === v.id), other = (await wing.events('shot')).filter((e) => e.vehicle === v.id && e.weapon === 0), gap = (l) => l.slice(1).map((e, i) => (e.at - l[i].at) / 1000);
    check('held trigger fires once per reload', shots.length === 3 && fired.length === 3 && waits.every((g) => Math.abs(g - total) < 0.35), `first ${(fired[0] / STEPS_A_SECOND).toFixed(2)} s after the trigger, gaps ${waits.map((g) => g.toFixed(2)).join(', ')} s, on the screen ${gap(shots).map((g) => g.toFixed(2)).join(', ')} s, for a ${total.toFixed(2)} s reload`);
    check('others see the same shots', other.length === shots.length, `${other.length}, gaps ${gap(other).map((g) => g.toFixed(2)).join(', ')} s`);
    await poll('the reload to finish', async () => (await shooter.state()).vehicle.weapons[0].reload === 0, 30_000);
  });
}

export async function dieAndReplay(match) {
  const { step, victim } = match;
  await step('death, replay and respawn', async () => {
    const seen = await victim.eval(() => ({ deploy: !!document.querySelector('html:not([data-rehearsal]) main.deploy'), title: document.querySelector('.death h2')?.textContent, rows: [...document.querySelectorAll('.death-words p')].map((x) => x.textContent), replay: window.game.replay.canvas.classList.contains('on') }));
    check('the victim is on the deploy screen with the replay', seen.deploy && seen.replay && /Destroyed by/.test(seen.title ?? ''), JSON.stringify(seen));
    const box = await victim.eval(() => { const { hits, replay } = window.game, [a, b] = [replay.canvas, document.querySelector('.death .replay')].map((x) => x.getBoundingClientRect()); return { off: Math.max(...['left', 'top', 'width', 'height'].map((k) => Math.abs(a[k] - b[k]))), size: `${Math.round(a.width)}x${Math.round(a.height)}`, lens: replay.camera.fov, corner: hits.canvas.classList.contains('on') }; });
    check('the replay fills its box with its own lens', box.off < 1 && box.lens === 26 && !box.corner, JSON.stringify(box));
    await victim.shot('08-death-replay');
  });
}

export async function liveAgain(match) {
  const { step, all, people, shooter, victim, rest } = match;
  await step('a second life after five seconds', async () => {
    await order(match.lobbyId, { player: victim.name, sp: 1500 });
    await poll('the deploy button', () => victim.eval(() => !!document.querySelector('.go:not(:disabled)')), 20_000);
    await all((p) => p.clear());
    const old = (await victim.state()).vehicle.id;
    const sides = await all((p) => p.state()), side = (p) => sides[people.indexOf(p)].team, watch = [victim, rest.find((p) => side(p) === side(victim)), shooter];
    await Promise.all(watch.map((p) => p.eval(() => { window.qa.frames = []; window.qa.rec = true; })));
    await victim.deploy('KV-2', '1');
    await sleep(2500);
    const rec = await Promise.all(watch.map((p) => p.eval(() => { window.qa.rec = false; return window.qa.frames; }))), id = (await victim.state()).vehicle.id;
    check('a new vehicle', id !== old);
    for (const [i, p] of watch.entries()) {
      const m = motion(rec[i], (f) => (f.me?.id === id ? f.me : f.o.find((x) => x.id === id)), (f) => f.now / 1000);
      check(`nothing flies across the map on ${p.name}`, m.step < 1 && (m.n > 20 || p === shooter), `largest step ${cm(m.step)}, ${m.n} frames`);
    }
    const cams = rec[0], first = cams.findIndex((f) => f.me?.id === id), far = first < 0 ? 0 : Math.max(...cams.slice(first).map((f) => dist(f.cam, f.me.p)));
    check('the camera starts at the vehicle', far < 40, `farthest ${far.toFixed(0)} m`);
    await victim.shot('09-second-life');
    const t = await victim.eval(async () => {
      const Q = window.qa, wait = (f) => new Promise((r) => { const go = () => { if (f()) r(performance.now()); else requestAnimationFrame(go); }; go(); });
      window.game.session.act({ type: 'bail' });
      const dead = await wait(() => !Q.me()?.alive), shown = await wait(() => document.querySelector('html:not([data-rehearsal]) main.deploy')), open = await wait(() => document.querySelector('.go:not(:disabled)'));
      return { shown: (shown - dead) / 1000, open: (open - dead) / 1000 };
    });
    check('respawn opens after five seconds', Math.abs(t.open - 5) < 0.6, `deploy screen after ${t.shown.toFixed(1)} s, button after ${t.open.toFixed(1)} s`);
  });
}
