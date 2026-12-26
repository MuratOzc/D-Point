export const suffix = (file, add) => file.replace(/(\.\w+)$/, `${add}$1`);
const base64 = (x) => Buffer.from(x).toString('base64');

/** How two pictures differ, how bright each is on average (0 to 255), and the difference drawn eightfold. The page only lends its canvas. */
export async function differ(page, made, drawn = true) {
  const r = await page.evaluate(async (list, drawn) => {
    const [a, b] = await Promise.all(list.map(async (x) => { const i = await createImageBitmap(await (await fetch(`data:image/*;base64,${x}`)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext('2d', { willReadFrequently: true }); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); }));
    const n = a.data.length / 4, light = [0, 0];
    let off = 0, most = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
      for (const [k, { data }] of [a, b].entries()) light[k] += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
      if (d > 8) off++;
      if (d > most) most = d;
      a.data[i] = a.data[i + 1] = a.data[i + 2] = Math.min(255, d * 8);
    }
    const out = { share: off / n, most, light: light.map((x) => x / n) };
    if (!drawn) return out;
    const cv = new OffscreenCanvas(a.width, a.height);
    cv.getContext('2d').putImageData(a, 0, 0);
    const bytes = new Uint8Array(await (await cv.convertToBlob()).arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { ...out, png: btoa(text) };
  }, made.map(base64), drawn);
  return { ...r, png: r.png && Buffer.from(r.png, 'base64') };
}
/** One JPEG of many pictures in rows, each with its name above it. */
export async function grid(page, items, cols, type = 'image/jpeg') {
  const text = await page.evaluate(async (items, cols, type) => {
    const made = await Promise.all(items.map(async ({ bytes, label }) => ({ label, i: await createImageBitmap(await (await fetch(`data:image/*;base64,${bytes}`)).blob()) }))), LINE = 24, GAP = 4;
    const W = Math.min(Math.max(...made.map((m) => m.i.width)), Math.floor(Math.max(1920, Math.min(2880, cols * 640)) / cols)), high = made.map((m) => Math.round((m.i.height * W) / m.i.width)), rows = Array.from({ length: Math.ceil(made.length / cols) }, (_, r) => Math.max(...high.slice(r * cols, r * cols + cols)) + LINE + GAP);
    const cv = new OffscreenCanvas(cols * (W + GAP) - GAP, rows.reduce((a, b) => a + b, 0)), c = cv.getContext('2d');
    c.fillStyle = '#111';
    c.fillRect(0, 0, cv.width, cv.height);
    c.font = '15px sans-serif';
    c.fillStyle = '#fff';
    for (const [n, { i, label }] of made.entries()) {
      const x = (n % cols) * (W + GAP), y = rows.slice(0, Math.floor(n / cols)).reduce((a, b) => a + b, 0);
      c.fillText(label, x + 6, y + 17, W - 12);
      c.drawImage(i, x, y + LINE, W, high[n]);
    }
    const bytes = new Uint8Array(await (await cv.convertToBlob({ type, quality: 0.9 })).arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  }, items.map((x) => ({ label: x.label, bytes: base64(x.bytes) })), cols, type);
  return Buffer.from(text, 'base64');
}
/** One JPEG with a row per place, the old picture left and the new one right. */
export async function sheet(page, rows) {
  const text = await page.evaluate(async (rows) => {
    const W = 800, H = 450, LINE = 26, cv = new OffscreenCanvas(W * 2 + 4, rows.length * (H + LINE)), c = cv.getContext('2d');
    c.fillStyle = '#111';
    c.fillRect(0, 0, cv.width, cv.height);
    c.font = '16px sans-serif';
    for (const [i, { label, old, now }] of rows.entries()) {
      const y = i * (H + LINE);
      c.fillStyle = '#fff';
      c.fillText(label, 8, y + 18);
      for (const [k, x] of [old, now].entries()) c.drawImage(await createImageBitmap(await (await fetch(`data:image/*;base64,${x}`)).blob()), k * (W + 4), y + LINE, W, H);
    }
    const bytes = new Uint8Array(await (await cv.convertToBlob({ type: 'image/jpeg', quality: 0.88 })).arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  }, rows.map((r) => ({ label: r.label, old: base64(r.old), now: base64(r.now) })));
  return Buffer.from(text, 'base64');
}
