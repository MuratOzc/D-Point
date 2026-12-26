import * as THREE from 'three';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { RISK_COLOUR, TIP_COLOUR } from './rackColours.ts';
import { rackFill, racksOf, total, type Mix, type Rack } from '../../battle/ammo.ts';
import { mainGun } from '../../battle/match/index.ts';
import { REVERSED } from '../gpu/depth.ts';

const MOST = 40, SQUASH = /* glsl */ `gl_Position.z=mix(${REVERSED}?gl_Position.w:-gl_Position.w,gl_Position.z,.1);`;

const ROUND = (() => {
  const g = new THREE.LatheGeometry([[0, -0.5], [0.5, -0.5], [0.5, 0.12], [0.36, 0.2], [0.36, 0.22], [0.36, 0.22], [0.33, 0.34], [0.2, 0.45], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)), 10).rotateX(Math.PI / 2);
  const p = g.getAttribute('position'), tip = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) tip[i] = p.getZ(i) > 0.215 ? 1 : 0;
  g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  return g;
})();

interface Box { rack: Rack; frame: THREE.Group; rounds: THREE.InstancedMesh; lit: THREE.InstancedBufferAttribute; edge: THREE.LineSegments; }

export class RackView {
  readonly hull = new THREE.Group();
  readonly racks: Rack[];
  fill: number[] = [];
  private readonly def: GroundDef;
  private readonly turret = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly boxes: Box[] = [];
  private readonly veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms: { fade: { value: 0 } },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform float fade;void main(){gl_FragColor=vec4(.004,.007,.006,fade*.62);}',
  }));
  private readonly body = new THREE.ShaderMaterial({
    transparent: true, uniforms: { fade: { value: 0 } },
    vertexShader: /* glsl */ `attribute float tip;attribute float lit;varying vec3 vN,vC;varying float vLit;
void main(){vN=normalize(normalMatrix*mat3(instanceMatrix)*normal);vLit=lit;vC=mix(vec3(.72,.53,.2),instanceColor,tip);
gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);${SQUASH}}`,
    fragmentShader: /* glsl */ `uniform float fade;varying vec3 vN,vC;varying float vLit;
void main(){float d=.34+.8*max(0.,dot(normalize(vN),vec3(.35,.8,.48)));vec3 c=mix(vec3(.02,.026,.022),vC*d,vLit);gl_FragColor=vec4(c,fade*mix(.42,1.,vLit));}`,
  });

  constructor(def: GroundDef) {
    this.def = def;
    this.turret.position.set(...def.turret.pivot);
    this.gun.position.set(...def.gun.pivot);
    this.hull.add(this.turret);
    this.turret.add(this.gun);
    this.racks = racksOf(def);
    for (const rack of this.racks) this.boxes.push(this.build(rack));
    this.veil.frustumCulled = false;
    this.veil.renderOrder = 49;
    this.hull.add(this.veil);
  }
  private build(rack: Rack): Box {
    const { center, size, rounds: hold = 1, group } = rack.def, count = Math.min(MOST, hold), frame = new THREE.Group();
    frame.position.set(...center);
    this[group].add(frame);
    const long = size.indexOf(Math.max(...size)), [a, b] = [0, 1, 2].filter((i) => i !== long) as [number, number], L = size[long], A = size[a], B = size[b];
    let best = { d: 0, l: 0, na: 1, nb: 1, nl: 1 };
    for (let nl = 1; nl <= 5; nl++) for (let na = 1; na <= count; na++) {
      const nb = Math.ceil(count / (nl * na)), l = (L / nl) * 0.95, d = Math.min((A / na) * 0.94, (B / nb) * 0.94, l / 3.4);
      if (d > best.d) best = { d, l: Math.min(l, d * 7.5), na, nb, nl };
    }
    const { d, l, na, nb, nl } = best, mesh = new THREE.InstancedMesh(ROUND.clone(), this.body, count), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(d, d, l), axis = new THREE.Vector3().setComponent(long, 1);
    q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
    const up = a === 1 ? 'a' : 'b';
    const cells: [number, number, number][] = [];
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) for (let k = 0; k < nl; k++) cells.push([i, j, k]);
    cells.sort((x, y) => (long === 1 ? x[2] - y[2] : up === 'a' ? x[0] - y[0] : x[1] - y[1]));
    cells.slice(0, count).forEach(([i, j, k], at) => {
      p.setComponent(a, ((i + 0.5) / na - 0.5) * A).setComponent(b, ((j + 0.5) / nb - 0.5) * B).setComponent(long, ((k + 0.5) / nl - 0.5) * L);
      mesh.setMatrixAt(at, m.compose(p, q, s));
      mesh.setColorAt(at, WHITE);
    });
    const lit = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    mesh.geometry.setAttribute('lit', lit);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...size.map((v) => v + 0.05) as [number, number, number])), new THREE.ShaderMaterial({
      transparent: true, uniforms: { fade: this.body.uniforms.fade, colour: { value: new THREE.Color(RISK_COLOUR[rack.risk]) } },
      vertexShader: `void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);${SQUASH}}`,
      fragmentShader: 'uniform float fade;uniform vec3 colour;void main(){gl_FragColor=vec4(colour*1.4,fade);}',
    }));
    for (const o of [mesh, edge]) { o.frustumCulled = false; o.renderOrder = 50; frame.add(o); }
    return { rack, frame, rounds: mesh, lit, edge };
  }
  set(mix: Mix) {
    const ammo = this.def.weapons[mainGun(this.def)].ammo, sum = total(mix) || 1;
    this.fill = rackFill(this.def, mix);
    const c = new THREE.Color();
    let before = 0;
    const held = this.fill.reduce((a, b) => a + b, 0) || 1;
    this.boxes.forEach((b, i) => {
      const hold = b.rack.def.rounds!, n = b.rounds.count, inside = this.fill[i], shown = inside <= 0 ? 0 : Math.max(1, Math.round((inside / hold) * n));
      for (let k = 0; k < n; k++) {
        b.lit.setX(k, k < shown ? 1 : 0);
        let at = ((before + ((k + 0.5) / Math.max(1, shown)) * inside) / held) * sum, type = 0;
        while (type < mix.length - 1 && at >= mix[type]) at -= mix[type++];
        b.rounds.setColorAt(k, c.set(TIP_COLOUR[ammo[type].shell.type] ?? '#93a4ae'));
      }
      before += inside;
      b.lit.needsUpdate = b.rounds.instanceColor!.needsUpdate = true;
    });
  }
  pose(s: VehicleState) {
    this.hull.position.copy(s.pos);
    this.hull.quaternion.copy(s.quat);
    this.turret.rotation.y = s.turretYaw;
    this.gun.rotation.x = -s.gunPitch;
  }
  set fade(f: number) { this.body.uniforms.fade.value = this.veil.material.uniforms.fade.value = f; this.hull.visible = f > 0.01; }
  top(i: number, out: THREE.Vector3) { return this.boxes[i].frame.localToWorld(out.set(0, this.racks[i].def.size[1] / 2, 0)); }
  dispose() {
    this.hull.removeFromParent();
    this.body.dispose();
    this.veil.geometry.dispose();
    this.veil.material.dispose();
    for (const b of this.boxes) { b.rounds.geometry.dispose(); b.rounds.dispose(); b.edge.geometry.dispose(); (b.edge.material as THREE.Material).dispose(); }
  }
}
const WHITE = new THREE.Color(1, 1, 1);
