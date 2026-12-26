import * as THREE from 'three';
import { Rng } from '../../core/math.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { HallSize } from './hallBuild.ts';
import * as P from './props.ts';

export function signs(z: HallSize): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const x = c.getContext('2d')!, font = '"Bahnschrift","DIN Alternate","Arial Narrow",sans-serif';
  const put = (row: number, text: string, color: string, px: number) => { x.fillStyle = color; x.font = `700 ${px}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 512, row * 256 + 128, 960); };
  put(0, z.key === 'bay' ? 'BAY 4' : z.key === 'hangar' ? 'HANGAR 2' : 'DOCK 1', 'rgba(38,52,48,.9)', 230);
  put(1, 'LIFT 5 T', 'rgba(20,20,18,.92)', 170);
  put(2, 'NO NAKED LIGHTS', 'rgba(140,38,28,.92)', 128);
  put(3, 'KEEP TRACKWAY CLEAR', 'rgba(38,52,48,.88)', 96);
  x.globalCompositeOperation = 'destination-out';
  const r = new Rng(5);
  for (let i = 0; i < 2600; i++) { x.globalAlpha = r.range(0.1, 0.6); x.fillRect(r.range(0, 1024), r.range(0, 1024), r.range(1, 7), r.range(1, 4)); }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const { hw, hl, eaves, bay } = z, parts = new P.Shop(), rows: number[] = [];
  const quad = (row: number, p: V3, w: number, yaw: number) => { parts.add(0, new THREE.PlaneGeometry(w, w / 4), new THREE.Matrix4().makeRotationY(yaw).setPosition(...p)); rows.push(row); };
  const k = hw / 14;
  quad(0, [-hw * 0.79, eaves * 0.7, -hl + 0.02], 4.4 * k ** 0.6, 0);
  quad(2, [hw * 0.8, 2.3, -hl + 0.02], 2.6 * k ** 0.5, 0);
  quad(3, [hw - 0.02, 2.1, bay * 0.98], 2.4, -Math.PI / 2);
  quad(3, [-hw + 0.02, 2.1, -bay * 0.98], 2.4, Math.PI / 2);
  quad(1, [0, eaves - 0.92, -hl * 0.42 + 0.45 + 0.02], 1.5 * k ** 0.5, 0);
  const g = parts.merged()!, uv = new Float32Array(rows.length * 12);
  rows.forEach((row, i) => { const v0 = 1 - (row + 1) / 4, v1 = 1 - row / 4; uv.set([0, v1, 0, v0, 1, v1, 0, v0, 1, v0, 1, v1], i * 12); });
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
  m.receiveShadow = true;
  return m;
}
