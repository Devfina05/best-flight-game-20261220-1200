// Ember Isles Sky Courier — every tuning number, colour and mission in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. World units are metres,
// speeds are metres per second inside the simulation and knots on the HUD.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const PLANE = {
  startAltitude: 210,
  cruiseSpeed: 62,
  maxSpeed: 118,
  stallSpeed: 27,
  minSpeed: 14,
  pitchRate: 0.85,        // rad/s at full elevator
  rollRate: 2.4,          // rad/s toward the bank the pilot asks for
  maxBank: 1.05,          // rad
  turnRate: 0.62,         // heading rad/s at full bank and cruise
  throttleRate: 0.55,     // throttle units per second
  fuelBurn: 0.55,         // fuel units per second at full throttle
  startFuel: 100,
  startHull: 100,
};

export const WORLD = {
  bound: 2600,            // soft wall: the courier turns back toward the isles
  cloudCeiling: 520,
  ringRadius: 34,
  dropRadius: 85,
};

export const MISSIONS = [
  {
    id: 'rings',
    name: '1 · RING RUN',
    brief: 'Thread all 8 sky-rings over the isles. Gold ring is next; centre hits pay double.',
    goal: 8,
    par: 150,
  },
  {
    id: 'cargo',
    name: '2 · CARGO COURIER',
    brief: 'Drop 5 supply crates on the glowing island pads. Press SPACE to release; lead the target!',
    goal: 5,
    par: 210,
  },
  {
    id: 'landing',
    name: '3 · EMBER LANDING',
    brief: 'Bring her home: gear down (G), under 110 kt, gentle sink, lined up on the lit runway.',
    goal: 1,
    par: 180,
  },
];

export const PALETTE = {
  skyTop: '#2e6fb7',
  skyMid: '#79b5dd',
  skyLow: '#f6c98b',
  sun: '#fff3c4',
  seaDeep: '#14608c',
  seaShallow: '#2f97b8',
  foam: 'rgba(255,255,255,0.55)',
  sand: '#ecd29a',
  grass: '#5da653',
  grassDark: '#3e7d43',
  rock: '#8a7a68',
  snow: '#f4f8fb',
  tree: '#2f6b3a',
  trunk: '#6b4a2f',
  runway: '#3c4148',
  runwayLine: '#f5f2e4',
  ringNext: '#ffc93c',
  ringTodo: 'rgba(120,220,255,0.85)',
  ringDone: 'rgba(110,255,170,0.5)',
  pad: '#ff7a59',
  planeBody: '#e8543f',
  planeCream: '#fff1d6',
  planeWing: '#f7b733',
  canopy: '#bfe9ff',
  panel: 'rgba(16,24,34,0.88)',
  panelEdge: 'rgba(255,201,60,0.65)',
  ink: '#f4f7fa',
  muted: '#b9c9d6',
  amber: '#ffc93c',
  green: '#5ee08a',
  red: '#ff5a4e',
  cyan: '#6fe3ff',
};

export const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO = '"SF Mono", "Cascadia Mono", Consolas, monospace';
export const BEST_KEY = 'ember-isles-sky-courier.best';
