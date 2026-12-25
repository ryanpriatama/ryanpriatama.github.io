// The stations, top to bottom. Each one measures its own piece of the page, builds its
// parts there, and hands its marbles to the next.
import hero from './hero.js';
import runs from './table.js';
import cache from './cache.js';
import route from './route.js';
import mono from './monolith.js';
import fan from './notify.js';
import shops from './shops.js';
import mobile from './mobile.js';
import cradle from './cradle.js';
import bowl from './bowl.js';

export const stations = [hero, runs, cache, route, mono, fan, shops, mobile, cradle, bowl];
