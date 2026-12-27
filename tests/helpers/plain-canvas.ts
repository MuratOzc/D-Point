type Call = (...a: never[]) => unknown;

const quiet = (own: Record<string, Call>): CanvasRenderingContext2D => {
  const c: Record<string, unknown> = { ...own, measureText: (s: string) => ({ width: s.length * 7 }), getTransform: () => ({ a: 1 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  return new Proxy(c, { get: (t, k) => t[k as string] ?? (() => {}), set: (t, k, v) => { t[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D;
};
export const quietCanvas = () => ({ width: 0, height: 0, getContext: () => quiet({}), transferToImageBitmap: () => ({ width: 8, height: 8, close() {} }) });

/** A canvas that notes every drawing for which Chrome (159, checked one by one in fresh browsers) keeps a smoothing surface as large as the canvas: all but one line, one rectangle or one arc to a path. */
export function plainCanvas(width: number, height: number, found: Set<string>): HTMLCanvasElement {
  let steps: string[] = [], dash = false;
  const add = (k: string) => () => { steps.push(k); }, draw = (k: string) => (shape?: unknown): void => {
    const path = steps.join(' '), simple = path === '' || path === 'moveTo' || path === 'rect' || (k !== 'clip' && (path === 'moveTo lineTo' || path === 'arc'));
    if (simple && !(dash && k === 'stroke') && typeof shape !== 'object') return;
    const at = new Error().stack!.split('\n').slice(2).map((l) => /at (\S+) .*[\\/](\w+\.ts:\d+)/.exec(l)).filter((m) => m && !/outline|pen|clip/.test(m[2]))[0];
    found.add(`${k} of ${typeof shape === 'object' ? 'a Path2D' : path}${dash ? ', dashed' : ''} in ${at ? `${at[1]} ${at[2]}` : '?'}`);
  };
  const c = quiet({
    beginPath: () => { steps = []; }, setLineDash: (d: number[]) => { dash = d.length > 0; },
    ...Object.fromEntries(['moveTo', 'lineTo', 'arc', 'rect', 'roundRect', 'closePath', 'ellipse', 'arcTo', 'quadraticCurveTo', 'bezierCurveTo'].map((k) => [k, add(k)])),
    ...Object.fromEntries(['fill', 'stroke', 'clip'].map((k) => [k, draw(k)])),
  });
  return { width, height, getContext: () => c } as unknown as HTMLCanvasElement;
}
