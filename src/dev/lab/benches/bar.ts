import { BAR_ART, Pictures } from '../../../play/hud/pictures.ts';
import type { Bench } from '../main.ts';

const GROUNDS = ['#7d8a58', '#eef2f5', '#e2c793', '#0b0f12'];
export default async function run({ canvas, params }: Bench): Promise<void> {
  canvas.style.display = 'none';
  const px = Number(params.get('px') ?? 48), box = document.createElement('canvas'), c = box.getContext('2d')!, cell = px + 8, art = new Pictures();
  Object.assign(box.style, { position: 'fixed', inset: '0' });
  box.width = innerWidth;
  box.height = innerHeight;
  document.body.append(box);
  await art.load();
  const list = [...BAR_ART.map((id) => ({ id, dim: false })), ...BAR_ART.slice(24, 34).map((id) => ({ id, dim: true }))], cols = Math.floor(innerWidth / cell), band = Math.ceil(list.length / cols) * (cell + 14) + 16;
  GROUNDS.forEach((g, b) => {
    c.fillStyle = g;
    c.fillRect(0, b * band, innerWidth, band);
    list.forEach(({ id, dim }, i) => {
      const x = (i % cols) * cell + 4, y = b * band + Math.floor(i / cols) * (cell + 14) + 6;
      c.fillStyle = 'rgba(12,16,14,.7)';
      c.fillRect(x, y, px, px);
      c.drawImage(art.at(id, px, dim)!, x, y);
      c.font = '600 11px sans-serif';
      c.fillStyle = b === 3 ? '#fff' : '#000';
      c.fillText(id.slice(0, 11), x, y + px + 11);
    });
  });
}
