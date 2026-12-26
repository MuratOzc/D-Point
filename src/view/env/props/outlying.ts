import * as THREE from 'three';
import { HOUSE } from '../../../world/design/wide.ts';

const WALLS = [0xc9bda4, 0xb9a98c, 0xa89a86, 0xd2c8b4, 0x9c8a76, 0xbfb09a, 0xc4b08c, 0xaea594], ROOFS = [0x6b4234, 0x5e3b30, 0x4d4844, 0x73483a, 0x52443c, 0x654438, 0x454446, 0x694a3d];
const FLAT_WALLS = [0xc2a27c, 0xb8966f, 0xcdb08c, 0xad8d68];

function body(roof: boolean, flat: boolean): THREE.BufferGeometry {
  const pos: number[] = [], quad = (...p: number[][]) => { for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...p[i]!); }, tri = (...p: number[][]) => { for (const q of p) pos.push(...q); };
  const h = 0.5, b = -0.4, r = 1.55;
  if (flat && roof) quad([-h, 1, h], [h, 1, h], [h, 1, -h], [-h, 1, -h]);
  else if (roof) {
    const o = 0.56, e = 0.95;
    quad([-o, e, o], [o, e, o], [o, r, 0], [-o, r, 0]);
    quad([o, e, -o], [-o, e, -o], [-o, r, 0], [o, r, 0]);
  } else {
    quad([-h, b, h], [h, b, h], [h, 1, h], [-h, 1, h]);
    quad([h, b, -h], [-h, b, -h], [-h, 1, -h], [h, 1, -h]);
    quad([h, b, h], [h, b, -h], [h, 1, -h], [h, 1, h]);
    quad([-h, b, -h], [-h, b, h], [-h, 1, h], [-h, 1, -h]);
    if (!flat) { tri([h, 1, h], [h, 1, -h], [h, r, 0]); tri([-h, 1, -h], [-h, 1, h], [-h, r, 0]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export class Outlying {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  constructor(houses: Float32Array, flat: boolean) {
    const n = houses.length / HOUSE;
    this.group.name = 'outlying';
    if (!n) return;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
    for (const roof of [false, true]) {
      const mesh = new THREE.InstancedMesh(body(roof, flat), this.material, n), of = flat ? FLAT_WALLS : roof ? ROOFS : WALLS;
      for (let i = 0; i < n; i++) {
        const [x, y, z, yaw, w, d, h, kind] = houses.subarray(i * HOUSE, (i + 1) * HOUSE);
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw!), new THREE.Vector3(w, h, d)));
        mesh.setColorAt(i, color.setHex(of[Math.floor(kind!) % of.length]!));
      }
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }
  dispose() {
    for (const m of this.group.children as THREE.InstancedMesh[]) { m.geometry.dispose(); m.dispose(); }
    this.material.dispose();
  }
}
