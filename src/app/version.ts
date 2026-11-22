// The app's version, from package.json at build time (`define` in vite.config.ts). Shown beside
// the title so the player can tell which build the hosted site is running.
declare const __APP_VERSION__: string;

export const APP_VERSION: string = __APP_VERSION__;
