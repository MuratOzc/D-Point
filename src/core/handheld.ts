export const handheld = (): boolean => typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
/** Pixels drawn for each CSS pixel at 100 %. A desktop stops at 2, a phone at 3. */
export const fullRatio = (): number => Math.min(devicePixelRatio, handheld() ? 3 : 2);
/** The same for flat drawings, where text and thin lines show every pixel. */
export const inkRatio = (): number => Math.min(devicePixelRatio, handheld() ? 4 : 2);
