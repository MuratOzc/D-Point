/** Order in which the solid parts of the world are drawn, near and cheap things first, so that what they hide costs nothing. Water blends with the ground below it and must stay behind it. */
export const ORDER = { tree: 1, farTree: 6, herbs: 7, grass: 8, ground: 9, water: 10 } as const;
