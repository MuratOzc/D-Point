import { check, dist, field, motion, note, order, pct, poll, sleep, told } from '../kit.mjs';

export async function deployAll(match) {
  const { step, all, a, shooter, victim, wing, ally } = match;
  await step('deploy four different vehicles', async () => {
    await Promise.all([shooter.deploy('Tiger', '2'), victim.deploy('T-34-85', '2'), wing.deploy('M4A3', '1'), ally.deploy('M18', '3')]);
    await poll('everyone in a vehicle and in sight of the team mate', async () => (await all((p) => p.state())).every((s) => s.vehicle?.alive && s.others.some((o) => o.alive && o.team === s.team)), 10_000);
    const s = await all((p) => p.state());
    check('four different vehicles', new Set(s.map((x) => x.vehicle.def)).size === 4, s.map((x) => x.vehicle.def).join(', '));
    await poll('the battle phase', async () => (await a.state()).phase === 'battle', 30_000);
  });
}

export async function driveTogether(match) {
  const { step, all, people, a } = match;
  await step('drive and watch each other', async () => {
    await all((p, i) => p.hold('KeyW', ...(i % 2 ? ['KeyA'] : [])));
    await sleep(3500);
    const from = await all((p) => p.state());
    await a.shot('04-drive');
    const rec = await all((p) => p.record(7000)), to = await all((p) => p.state());
    await all((p) => p.hold());
    people.forEach((p, i) => {
      const own = motion(rec[i], (f) => f.me, (f) => f.now / 1000);
      check(`${p.name} drives smoothly`, own.n > 40 && own.p99 < 0.2 && own.step < 2 && own.back <= 3 && dist(from[i].vehicle.pos, to[i].vehicle.pos) > 3, `${told(own)}, moved ${dist(from[i].vehicle.pos, to[i].vehicle.pos).toFixed(0)} m, corrections ${to[i].corrections}`);
      for (const o of to[i].others) {
        const m = motion(rec[i], (f) => f.o.find((x) => x.id === o.id), (f) => f.r);
        check(`  ${p.name} sees ${o.name} move smoothly`, m.n > 40 && m.p99 < 0.15 && m.step < 2 && m.back <= 3, told(m));
      }
    });
    check('no pose was refused', to.every((s) => s.corrections === 0));
    note('round trip', to.map((s) => `${Math.round(s.rtt * 1000)} ms, view ${Math.round(s.delay * 1000)} ms behind`).join('; '));
    note('frame rate', rec.map((f) => `${Math.round((f.length - 1) / ((f.at(-1).now - f[0].now) / 1000))} fps`).join(', '));
    note('unevenness of the shared clock per frame', rec.map((f) => `${(pct(f.slice(1).map((x, i) => Math.abs(x.r - f[i].r - (x.now - f[i].now) / 1000)), 0.99) * 1000).toFixed(1)} ms`).join(', '));
    await sleep(2500);
  });
}

export async function lookClose(match) {
  const { step, all, people, shooter, victim } = match;
  await step('look at each other up close', async () => {
    const s2 = await field(shooter, 60);
    if (!s2) { note('skipped', 'no level ground'); return; }
    const s = await all((p) => p.state()), i = people.indexOf(shooter), foe = people.find((p, k) => s[k].vehicle?.alive && p !== shooter && p !== victim);
    if (!foe || !s[i].vehicle?.alive) { note('skipped', 'nobody is alive'); return; }
    await order(match.lobbyId, { player: shooter.name, at: [...s2.a, s2.yaw] });
    await order(match.lobbyId, { player: foe.name, at: [...s2.b, s2.yaw + 2] });
    await sleep(1500);
    await shooter.eval((id) => { window.qa.target = id; }, (await foe.state()).vehicle.id);
    await sleep(3000);
    await shooter.shot('12-close');
    await shooter.eval(() => { window.qa.target = null; });
    await shooter.page.keyboard.press('ShiftLeft');
    await sleep(600);
    await shooter.shot('13-sight');
    await shooter.page.keyboard.press('ShiftLeft');
  });
}
