import { check, motion, order, poll, sleep, told } from '../kit.mjs';

export async function fly(match) {
  const { step, shooter, victim } = match;
  await step('aircraft', async () => {
    await order(match.lobbyId, { player: victim.name, sp: 3000 });
    await poll('the deploy button', () => victim.eval(() => !!document.querySelector('.go')), 20_000);
    await victim.deploy('P-51');
    const s = await victim.state(), refused = s.corrections;
    check('the aircraft starts in the air at speed', s.vehicle.def === 'p51d' && s.vehicle.speed > 60, `${Math.round(s.vehicle.speed * 3.6)} km/h`);
    await sleep(1500);
    await victim.eval(() => { const t = window.qa.me().pos; window.qa.turn = setInterval(() => { window.game.input.dx += 6; }, 30); return t.x; });
    const [own, far] = await Promise.all([victim.record(6000), shooter.record(6000)]);
    await victim.shot('11-aircraft');
    await victim.eval(() => clearInterval(window.qa.turn));
    const id = (await victim.state()).vehicle.id, m = motion(own, (f) => f.me, (f) => f.now / 1000), r = motion(far, (f) => f.o.find((x) => x.id === id), (f) => f.r);
    check('it flies smoothly for the pilot', m.p99 < 0.6 && m.back === 0, told(m));
    check('and for an observer', r.p99 < 1 && r.back === 0 && r.n > 60, told(r));
    check('flight poses are accepted', (await victim.state()).corrections === refused);
  });
}
