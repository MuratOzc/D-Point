// Is a battle on held time the same as in real time?   node tools/debug.mjs "eval @tools/e2e/same-time.js"
// Each case gets the same input in every tick, once without drawing and once in real time with every frame drawn; the whole state is compared to the last bit.
// The aim is an input too: left to the camera it would follow the frames, not the ticks.
const CASES = {
  drive: { map: 'map valley seed=7 veh=t34_85 bots=4 foes=4', set: [], ticks: 900, input: (n, i) => { i.throttle = n < 780 ? 1 : 0; i.steer = Math.sin(n / 70) * 0.6; i.brake = n > 820; } },
  shot: { map: 'map valley seed=7 veh=tiger1', set: () => { const { m, a, b } = lane(); return m && [`put me ${a}@${b}`, `foe t34_85 as=T1 at=${b}@${a}`]; }, ticks: 420, input: (n, i, v, w) => { const t = w.vehicles.get(d.names.get('T1')); i.aim.set(t.pos.x - v.pos.x, t.pos.y - 0.9 - v.pos.y, t.pos.z - v.pos.z).normalize(); i.zeroM = 200; i.fire = n === 200; } },
  collapse: { map: 'map city seed=7 veh=t34_85', set: [], ticks: 480, input: (n) => { if (n === 30) { const p = d.solo.map.props.find((q) => q.kind === 'brick_cell'); d.blast(`${p.x},${p.y + 1},${p.z}`, { kg: '400' }); } } },
};
function lane() {
  const m = d.solo.map, V = d.game.camera.position.constructor, eye = (x, z, h) => new V(x, m.height(x, z) + h, z), n = new V(), flat = (x, z) => m.normal(x, z, n).y > 0.996 && m.height(x, z) > m.waterLevel + 2 && !m.queryProps(x, z, 12, []).length;
  for (let x = -900; x < 900; x += 40) for (let z = -900; z < 900; z += 40) if (flat(x, z) && flat(x + 200, z) && Math.abs(m.height(x, z) - m.height(x + 200, z)) < 2 && m.visible(eye(x, z, 1.8), eye(x + 200, z, 0.8), new Set())) return { m, a: `${x},${z}`, b: `${x + 200},${z}` };
  throw new Error('no lane');
}
const out = {};
for (const [name, c] of Object.entries(CASES)) {
  const got = [];
  for (const how of ['run', 'live']) {
    await d.order(c.map);
    for (const o of typeof c.set === 'function' ? c.set() : c.set) await d.order(o);
    const session = d.solo, { sim } = session, step = sim.step.bind(sim), marks = [];
    let n = 0;
    sim.step = (dt) => { const i = session.input, v = d.me; if (n < c.ticks) { Object.assign(i, { throttle: 0, steer: 0, brake: false, fire: false, fireSecondary: false, freeLook: false, zeroM: 0 }); i.aim.set(Math.sin(n / 90), 0.02, Math.cos(n / 90)).normalize(); c.input(n, i, v, sim.world); } step(dt); if (++n % 60 === 0 && n <= c.ticks) marks.push(d.hash()); };
    const t = d.clock.wall();
    if (how === 'run') await d.order(`run ${c.ticks / 60}`); else while (n < c.ticks) await d.order('live 1');
    const e = d.log.map((x) => x.e), hit = e.find((x) => x.t === 'hit')?.report;
    got.push({ how, tookS: Math.round((d.clock.wall() - t) / 100) / 10, last: marks.at(-1), marks, saw: { shots: e.filter((x) => x.t === 'shot').length, hit: hit && `${hit.outcome} ${Math.round(hit.distM)} m`, broken: sim.world.destroyed.size, craters: sim.world.craters.length, pos: d.state().me?.pos } });
  }
  out[name] = { same: got[0].marks.join() === got[1].marks.join(), comparedS: got[0].marks.length, firstDifferentS: got[0].marks.findIndex((m, k) => m !== got[1].marks[k]) + 1 || null, runs: got.map(({ how, tookS, last, saw }) => ({ how, tookS, last, saw })) };
}
return out;
