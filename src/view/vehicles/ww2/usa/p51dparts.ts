import type { V3 } from '../../../../core/types/ids.ts';
import { body } from '../../../../content/air/lines.ts';
import { add, type AirBuilder, mix, type Style, sub } from '../../air/build.ts';
import { c, HOT, wheel } from '../../air/details.ts';
import { fold, leg } from '../../air/live.ts';

const WHITE = c(0xb9bdbb), CHROME = c(0xe2e5e6, 0.5), STEEL: Style = { mat: 'steel' };
const TOP: V3 = [1.78, -0.42, 0.36], RIM = 0.343;
export const mainLeg = (gearHeight: number) => {
  const axle: V3 = [1.805, RIM - gearHeight, 0.585];
  return { top: TOP, axle, ...fold(sub(axle, TOP), [-1, -0.02, -0.15]) };
};
export function mainGear(b: AirBuilder, g: ReturnType<typeof mainLeg>) {
  b.own(leg(g.angle), g.top, g.axis, () => {
    const foot = add(g.axle, [-0.02, RIM + 0.09, -0.07]), at = (t: number, z = 0, x = 0): V3 => add(mix(g.top, foot, t), [x, 0, z]), hub = add(g.axle, [-0.15, 0, 0]);
    b.rod(WHITE, at(-0.05), at(0.62), 0.062, 0.058, 14);
    b.rod(WHITE, at(0.56), at(0.64), 0.072, 0.072, 14);
    b.rod(CHROME, at(0.62), foot, 0.043, 0.043, 14);
    b.sphere(WHITE, foot, 0.062, [1, 0.9, 1], 12);
    b.tube(WHITE, [foot, add(foot, [-0.09, -0.03, 0.01]), mix(add(foot, [-0.15, -0.1, 0.02]), hub, 0.3), hub], 0.036, 9);
    b.rod(STEEL, hub, g.axle, 0.036);
    b.rod(WHITE, at(0.64, -0.06), at(0.8, -0.17), 0.018);
    b.rod(WHITE, at(0.8, -0.17), at(0.98, -0.05), 0.018);
    b.rod(WHITE, at(0.08, -0.03, -0.3), at(0.5, 0, -0.03), 0.026);
    b.tube(c(0x1a1a1a), [at(0.1, 0.07), at(0.6, 0.08), at(0.85, 0.12), add(foot, [-0.1, -0.02, 0.05]), add(hub, [0, 0.05, 0.03])], 0.008, 5);
    wheel(b, g.axle, RIM, 0.215);
  }, 'gear');
}
export function tailGear(b: AirBuilder) {
  const post: V3 = [0, -0.16, -3.98], hub: V3 = [0, -0.7, -4.34];
  b.own(leg(-2.1, 0.2, 0.9), post, [1, 0, 0], () => {
    const crown: V3 = [0, -0.49, -4.27];
    b.rod(STEEL, post, crown, 0.038, 0.034);
    b.box(STEEL, crown, [0.18, 0.05, 0.07]);
    b.both(() => b.rod(STEEL, add(crown, [0.075, 0, 0]), add(hub, [0.075, 0, 0]), 0.016));
    wheel(b, hub, 0.16, 0.1);
  }, 'gear');
}
const SHROUD = body([[2.5, 0.135, 0.012, 0.02, 0.02, 2, 2, 0.385], [2.43, 0.135, 0.04, 0.062, 0.062, 2, 2, 0.388], [2.25, 0.135, 0.05, 0.075, 0.075, 2.4, 2.4, 0.4], [1.5, 0.135, 0.05, 0.075, 0.075, 2.4, 2.4, 0.452], [1.27, 0.135, 0.035, 0.06, 0.06, 2, 2, 0.463], [1.12, 0.135, 0.008, 0.015, 0.015, 2, 2, 0.468]]);
export function exhausts(b: AirBuilder) {
  b.loft(SHROUD, { seg: 6 });
  for (let i = 0; i < 6; i++) {
    const z = 2.35 - i * 0.185, x = 0.395 + i * 0.0125;
    b.tube(c(0x4a3a30, HOT.soot), [[x, 0.14, z + 0.04], [x + 0.055, 0.14, z], [x + 0.095, 0.135, z - 0.09]], 0.041, 9);
    b.disc({ mat: 'dark' }, [x + 0.096, 0.135, z - 0.0915], 0.034, [0, Math.PI - 0.42, 0], 12);
  }
}
export function radiatorDoor(b: AirBuilder) {
  const hinge: V3[] = [[0.25, -0.81, -2.9], [-0.25, -0.81, -2.9]], edge: V3[] = [[-0.22, -0.8, -3.34], [0.22, -0.8, -3.34]];
  b.slab([...hinge, ...edge], 0.022);
  b.both(() => b.slab([hinge[0], edge[1], [0.225, -0.64, -3.3]], 0.012, { mat: 'dark' }));
  b.poly([[0.22, -0.655, -3.24], [-0.22, -0.655, -3.24], [-0.22, -0.78, -3.24], [0.22, -0.78, -3.24]], [0, -0.7, -4], { mat: 'dark' });
}
