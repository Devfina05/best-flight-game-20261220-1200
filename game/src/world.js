// The Ember Isles: island shapes, terrain height, the runway, sky-rings, cargo
// pads, clouds, trees and houses. Everything is placed by hand or by a seeded
// generator, so every sortie flies the same recognisable archipelago.
// Coordinates: x east, z north, y altitude, all in metres. Sea level is y = 0.

import { WORLD } from './config.js';

/** Small seeded generator so scenery is identical on every load. */
export function makeRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Each island is a smooth hill: centre, radii and peak height. Overlapping
// hills merge into one landmass, which is how the big home island is built.
export const ISLANDS = [
  { x: 0, z: 0, rx: 620, rz: 460, peak: 46, name: 'Ember Home' },
  { x: -260, z: 190, rx: 330, rz: 260, peak: 88, name: 'Kite Hill' },
  { x: 330, z: -210, rx: 300, rz: 240, peak: 64, name: 'Lantern Isle' },
  { x: -980, z: 760, rx: 420, rz: 330, peak: 150, name: 'Sable Peak' },
  { x: 1050, z: 820, rx: 460, rz: 360, peak: 118, name: 'Gullreach' },
  { x: 1150, z: -780, rx: 380, rz: 300, peak: 92, name: 'Tidewater' },
  { x: -1120, z: -720, rx: 430, rz: 340, peak: 132, name: 'Cinder Cay' },
  { x: 60, z: 1420, rx: 520, rz: 380, peak: 104, name: 'Northlight' },
  { x: -160, z: -1500, rx: 480, rz: 360, peak: 96, name: 'Southmere' },
  { x: 1750, z: 120, rx: 330, rz: 280, peak: 76, name: 'Far Lantern' },
  { x: -1780, z: 60, rx: 340, rz: 270, peak: 84, name: 'West Ember' },
];

/** Terrain height at a point; 0 (or below) is open sea. */
export function terrainHeight(x, z) {
  let height = -6;
  for (const island of ISLANDS) {
    const dx = (x - island.x) / island.rx;
    const dz = (z - island.z) / island.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.44) {
      const falloff = Math.max(0, 1 - d2);
      height = Math.max(height, island.peak * falloff * falloff - 4);
    }
  }
  return height;
}

export function isLand(x, z) {
  return terrainHeight(x, z) > 1.5;
}

// The home runway runs north-south on the flat south shore of Ember Home.
// Threshold at z = -330, far end at z = 170; landing heading is north (000°).
export const RUNWAY = {
  x: 120,
  zNear: -330,
  zFar: 170,
  halfWidth: 26,
  altitude: 14,
  heading: 0,
};

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.halfWidth && z >= RUNWAY.zNear && z <= RUNWAY.zFar;
}

/** The 8 sky-rings of the Ring Run, a tour of the archipelago. */
export const RINGS = [
  { x: 120, y: 150, z: 520 },
  { x: -420, y: 190, z: 980 },
  { x: -980, y: 250, z: 760 },
  { x: -240, y: 300, z: 1420 },
  { x: 720, y: 260, z: 1180 },
  { x: 1150, y: 200, z: 420 },
  { x: 1050, y: 170, z: -560 },
  { x: 330, y: 150, z: -980 },
];

/** Cargo pads: glowing drop zones on five outlying islands. */
export const PADS = [
  { x: -980, z: 700, name: 'Sable Peak village' },
  { x: 1050, z: 780, name: 'Gullreach dock' },
  { x: 1150, z: -820, name: 'Tidewater farm' },
  { x: -1120, z: -760, name: 'Cinder Cay mine' },
  { x: 60, z: 1380, name: 'Northlight beacon' },
].map((pad) => ({ ...pad, y: Math.max(4, terrainHeight(pad.x, pad.z)) }));

/** Clouds the courier can punch through, with a little turbulence inside. */
export const CLOUDS = (() => {
  const rand = makeRandom(20261220);
  const clouds = [];
  for (let i = 0; i < 46; i += 1) {
    clouds.push({
      x: (rand() - 0.5) * 4200,
      y: 300 + rand() * 190,
      z: (rand() - 0.5) * 4200,
      r: 90 + rand() * 170,
      puffs: 4 + Math.floor(rand() * 4),
      seed: rand() * 100,
    });
  }
  return clouds;
})();

/** Trees scattered on land below the treeline, houses near the runway town. */
export const TREES = (() => {
  const rand = makeRandom(77123);
  const trees = [];
  let guard = 0;
  while (trees.length < 340 && guard < 6000) {
    guard += 1;
    const island = ISLANDS[Math.floor(rand() * ISLANDS.length)];
    const x = island.x + (rand() - 0.5) * 2 * island.rx;
    const z = island.z + (rand() - 0.5) * 2 * island.rz;
    const y = terrainHeight(x, z);
    if (y < 5 || y > 95 || onRunway(x, z)) continue;
    trees.push({ x, y, z, h: 13 + rand() * 15, lean: (rand() - 0.5) * 0.16 });
  }
  return trees;
})();

export const HOUSES = (() => {
  const rand = makeRandom(4451);
  const houses = [];
  const spots = [
    [-60, -260], [10, -300], [230, -250], [-120, -160], [260, -90],
    [-40, 60], [300, 40], [-180, 320], [420, -320], [60, -420],
    [1020, 740], [1100, 860], [-1020, 660], [1180, -760], [20, 1330],
  ];
  for (const [x, z] of spots) {
    houses.push({
      x, z,
      y: Math.max(3, terrainHeight(x, z)),
      w: 26 + rand() * 16,
      h: 14 + rand() * 10,
      roof: ['#c2503c', '#3f6d8e', '#d98a3d', '#5d7a4a'][Math.floor(rand() * 4)],
      lit: rand() > 0.35,
    });
  }
  return houses;
})();

/** The lighthouse on Lantern Isle, with a rotating beam at dusk. */
export const LIGHTHOUSE = { x: 430, z: -320, y: Math.max(6, terrainHeight(430, -320)), h: 74 };

/** Wind at a moment: a gentle crosswind with slow gusts, in m/s. */
export function windAt(time) {
  return {
    x: 3.2 + Math.sin(time * 0.11) * 2.4 + Math.sin(time * 0.53) * 0.8,
    z: -1.4 + Math.cos(time * 0.09) * 1.6,
  };
}

export { WORLD };
