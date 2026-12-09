// Interface/MapPreview — small top-down pictures of the real generated maps (same tiles the match uses),
// drawn on a 2D canvas so the mode screen can show what each arena looks like. Cached per theme+layout.
import { generateMap } from '../maps/MapGen.js';

const COLORS = {
  desert: { bg: '#c9965c', floor: ['#f0c987', '#e9bd78'], wall: '#c9784a', crate: '#a8703e', bush: '#8f9a3a', water: '#5ab0e0', bridge: '#a9683a', deco: '#b8845a' },
  lab: { bg: '#1c2130', floor: ['#3a4256', '#343b4e'], wall: '#6d7589', crate: '#3a6fd5', bush: '#2fd6a0', water: '#2a5aa0', bridge: '#5d6577', deco: '#52f3ff' },
  forest: { bg: '#3f7a30', floor: ['#6fbf4a', '#66b545'], wall: '#8e97ab', crate: '#b5653a', bush: '#2f7f2c', water: '#3aa0e0', bridge: '#a9683a', deco: '#2f5f2a' },
  frozen: { bg: '#9cc4e4', floor: ['#eef6ff', '#e2eefb'], wall: '#7fc4f0', crate: '#8a6a5a', bush: '#4a9a80', water: '#4a9ad0', bridge: '#c8e4f8', deco: '#b8c8dc' },
};

const cache = new Map();

/** Returns a data: URL of the map for this theme and layout ('showdown' | 'teams' | 'boss'). */
export function mapPreview(theme, layout, w = 168, h = 100) {
  const key = `${theme}|${layout}|${w}x${h}`;
  if (cache.has(key)) return cache.get(key);
  const map = generateMap(theme, layout);
  const C = COLORS[theme];
  const cv = document.createElement('canvas');
  const dpr = 2;
  cv.width = w * dpr; cv.height = h * dpr;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = C.bg;
  g.fillRect(0, 0, w, h);
  // team maps are taller than wide: draw them rotated so they fill the landscape card
  const rot = map.h > map.w;
  const cols = rot ? map.h : map.w, rows = rot ? map.w : map.h;
  const s = Math.min(w / cols, h / rows);
  const ox = (w - cols * s) / 2, oy = (h - rows * s) / 2;
  for (let j = 0; j < map.h; j++) {
    for (let i = 0; i < map.w; i++) {
      const t = map.tiles[j][i];
      const x = rot ? j : i, y = rot ? map.w - 1 - i : j;
      g.fillStyle = t === '#' ? C.wall : t === 'X' ? C.crate : t === 'g' ? C.bush : t === 'w' ? C.water : t === '=' ? C.bridge : t === 'T' || t === 'R' ? C.deco : C.floor[(i + j) % 2];
      g.fillRect(ox + x * s, oy + y * s, s + 0.4, s + 0.4);
    }
  }
  // spawn markers: team colours, or white for free-for-all
  for (const sp of map.spawns) {
    const i = sp.x - map.ox - 0.5, j = sp.z - map.oz - 0.5;
    const x = rot ? j : i, y = rot ? map.w - 1 - i : j;
    g.fillStyle = sp.team === 0 ? '#4aa8ff' : sp.team === 1 ? '#ff5a5a' : '#ffffff';
    g.strokeStyle = '#1d1424';
    g.lineWidth = 1;
    g.beginPath();
    g.arc(ox + (x + 0.5) * s, oy + (y + 0.5) * s, Math.max(1.8, s * 0.7), 0, Math.PI * 2);
    g.fill(); g.stroke();
  }
  const url = cv.toDataURL('image/png');
  cache.set(key, url);
  return url;
}
