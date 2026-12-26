import { AIR_IDS, GROUND_IDS, getAir, getGround } from '../src/content/index.ts';
import { driveTrial, flightTrial } from '../tests/helpers/trials.ts';

const only = process.argv.slice(2);
const pick = (ids) => ids.filter((id) => !only.length || only.includes(id));
const s = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
const table = (title, rows) => { if (rows.length) { console.log(`\n${title}`); console.table(Object.fromEntries(rows)); } };

for (const era of ['ww2', 'modern']) {
  table(`${era} ground (km/h, s, m)`, pick(GROUND_IDS[era]).map((id) => {
    const d = getGround(id), road = driveTrial(d, 'road'), grass = driveTrial(d, 'grass');
    return [id, {
      't': d.massT, 'hp/t': s(d.powerHp / d.massT), 'road top': s(road.top, 0), '0-20': s(road.to20), '0-32': s(road.to32), '0-40': s(road.to40), 'stop m': s(road.brakeM, 0),
      '360 at speed': s(road.turnTop), 'grass top': s(grass.top, 0), 'grass 0-20': s(grass.to20), 'grass 360': s(grass.turnTop), 'at km/h': s(grass.turnKmh, 0), 'spot 360': s(grass.pivot),
      'turret deg/s': d.turret.traverseDegS, stab: d.gun.stabilizer,
    }];
  }));
  table(`${era} air at sea level (km/h, s, m/s)`, pick(AIR_IDS[era]).map((id) => {
    const r = flightTrial(getAir(id));
    return [id, {
      'top': s(r.top, 0), 'top dry': s(r.dry, 0), 'first 360': s(r.turnFirst), 'sustained 360': s(r.turnSustained), 'g': s(r.turnG), 'at km/h': s(r.turnKmh, 0), 'peak g': s(r.peakG),
      'climb m/s': s(r.climb, 0), 'at deg': r.climbDeg, 'roll deg/s': s(r.rollDegS, 0),
    }];
  }));
}
