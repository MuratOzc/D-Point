declare const GAME_VERSION: string;
export const VERSION = typeof GAME_VERSION === 'undefined' ? 'development' : GAME_VERSION;
