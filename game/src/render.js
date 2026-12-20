// The renderer: a hand-rolled perspective camera behind the courier plane,
// painter-sorted islands, sea, runway, rings, cargo pads, clouds and the
// aircraft itself, all in flat-shaded canvas shapes. No library, no images —
// every pixel is drawn from the world data each frame.

import { FIELD, PALETTE } from './config.js';
import { CLOUDS, HOUSES, ISLANDS, LIGHTHOUSE, PADS, RINGS, RUNWAY, TREES, terrainHeight } from './world.js';

const FOCAL = 760;
const NEAR = 9;

export class Camera {
  constructor(flight) {
    this.flight = flight;
    // Chase camera: behind and above the plane, lagging the bank a little so
    // the horizon rolls gently instead of fighting the pilot.
    this.heading = flight.heading;
    this.roll = flight.bank * 0.55;
    this.pitch = flight.pitch * 0.7;
    const back = 46;
    this.x = flight.x - Math.sin(flight.heading) * back;
    this.y = flight.y + 13;
    this.z = flight.z - Math.cos(flight.heading) * back;
    this.fx = Math.sin(this.heading);
    this.fz = Math.cos(this.heading);
    this.rx = Math.cos(this.heading);
    this.rz = -Math.sin(this.heading);
  }

  /** World point -> camera space {x right, y up, z ahead}. */
  toCam(x, y, z) {
    const dx = x - this.x;
    const dy = y - this.y;
    const dz = z - this.z;
    return {
      x: dx * this.rx + dz * this.rz,
      y: dy + (dx * this.fx + dz * this.fz) * Math.sin(this.pitch),
      z: dx * this.fx + dz * this.fz,
    };
  }

  /** Camera point (z already > NEAR) -> screen point, horizon rolled. */
  toScreen(cam) {
    const sx = FIELD.width / 2 + (cam.x / cam.z) * FOCAL;
    const sy = FIELD.height * 0.46 - (cam.y / cam.z) * FOCAL;
    const cx = FIELD.width / 2;
    const cy = FIELD.height * 0.46;
    const cos = Math.cos(-this.roll);
    const sin = Math.sin(-this.roll);
    return {
      x: cx + (sx - cx) * cos - (sy - cy) * sin,
      y: cy + (sx - cx) * sin + (sy - cy) * cos,
      scale: FOCAL / cam.z,
      z: cam.z,
    };
  }

  project(x, y, z) {
    const cam = this.toCam(x, y, z);
    if (cam.z < NEAR) return null;
    return this.toScreen(cam);
  }

  /** Project a world polygon, clipping it against the near plane first. */
  polygon(ctx, points, fill, stroke) {
    let cam = points.map((p) => this.toCam(p.x, p.y, p.z));
    const clipped = [];
    for (let i = 0; i < cam.length; i += 1) {
      const a = cam[i];
      const b = cam[(i + 1) % cam.length];
      const aIn = a.z >= NEAR;
      const bIn = b.z >= NEAR;
      if (aIn) clipped.push(a);
      if (aIn !== bIn) {
        const t = (NEAR - a.z) / (b.z - a.z);
        clipped.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR });
      }
    }
    cam = clipped;
    if (cam.length < 3) return false;
    ctx.beginPath();
    cam.forEach((p, i) => {
      const s = this.toScreen(p);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
    return true;
  }

  line(ctx, a, b, style, width) {
    const pa = this.project(a.x, a.y, a.z);
    const pb = this.project(b.x, b.y, b.z);
    if (!pa || !pb) return;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function drawSky(ctx, flight, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.45, PALETTE.skyMid);
  grad.addColorStop(0.72, PALETTE.skyLow);
  grad.addColorStop(1, '#f2a56b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Low sun to the north-west; it slides across the sky as you turn.
  const sunBearing = -0.7;
  let rel = sunBearing - flight.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  if (Math.abs(rel) < 1.15) {
    const sx = FIELD.width / 2 + Math.tan(rel) * FOCAL;
    const sy = FIELD.height * 0.34 + flight.pitch * 180;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 240);
    glow.addColorStop(0, 'rgba(255,243,196,0.95)');
    glow.addColorStop(0.25, 'rgba(255,205,120,0.45)');
    glow.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 240, sy - 240, 480, 480);
    ctx.beginPath();
    ctx.arc(sx, sy, 34, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sun;
    ctx.fill();
  }
  void time;
}

function drawSea(ctx, cam, flight, time) {
  const R = 9500;
  cam.polygon(ctx, [
    { x: flight.x - R, y: 0, z: flight.z - R },
    { x: flight.x + R, y: 0, z: flight.z - R },
    { x: flight.x + R, y: 0, z: flight.z + R },
    { x: flight.x - R, y: 0, z: flight.z + R },
  ], PALETTE.seaDeep);
  // Sun-glitter lane and a moving wave grid give the water speed cues.
  const step = 220;
  const x0 = Math.floor((flight.x - 2600) / step) * step;
  const z0 = Math.floor((flight.z - 2600) / step) * step;
  ctx.lineCap = 'round';
  for (let gx = x0; gx < flight.x + 2600; gx += step) {
    for (let gz = z0; gz < flight.z + 2600; gz += step) {
      if (terrainHeight(gx, gz) > 2) continue;
      const shimmer = 0.5 + 0.5 * Math.sin(time * 1.7 + gx * 0.02 + gz * 0.013);
      const a = cam.project(gx, 0.4, gz);
      if (!a || a.z > 2800) continue;
      const len = Math.max(2, 26 * a.scale * (0.6 + shimmer * 0.7));
      ctx.beginPath();
      ctx.moveTo(a.x - len / 2, a.y);
      ctx.lineTo(a.x + len / 2, a.y);
      ctx.strokeStyle = `rgba(190,235,255,${0.10 + shimmer * 0.22})`;
      ctx.lineWidth = Math.max(1, 2.2 * a.scale);
      ctx.stroke();
    }
  }
}

const LEVEL_COLOURS = [
  [1.5, PALETTE.sand],
  [7, '#8fbf6a'],
  [20, PALETTE.grass],
  [48, PALETTE.grassDark],
  [86, '#6d7f52'],
  [118, PALETTE.rock],
  [142, PALETTE.snow],
];

function drawIsland(ctx, cam, island) {
  for (const [height, colour] of LEVEL_COLOURS) {
    if (height > island.peak - 3) continue;
    const d = Math.sqrt(Math.max(0.01, 1 - Math.sqrt((height + 4) / island.peak)));
    const points = [];
    const segments = 30;
    for (let i = 0; i < segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      // A wobble on the outline keeps coasts from looking like ellipses.
      const wobble = 1 + 0.07 * Math.sin(a * 3 + island.x * 0.01) + 0.05 * Math.sin(a * 5 + island.z * 0.01);
      points.push({
        x: island.x + Math.cos(a) * island.rx * d * wobble,
        y: height,
        z: island.z + Math.sin(a) * island.rz * d * wobble,
      });
    }
    cam.polygon(ctx, points, colour, 'rgba(40,70,40,0.18)');
  }
  // Foam ring at the waterline.
  const foam = [];
  for (let i = 0; i < 34; i += 1) {
    const a = (i / 34) * Math.PI * 2;
    const d = Math.sqrt(Math.max(0.01, 1 - Math.sqrt(5 / island.peak))) * 1.03;
    foam.push({ x: island.x + Math.cos(a) * island.rx * d, y: 0.7, z: island.z + Math.sin(a) * island.rz * d });
  }
  ctx.lineWidth = 2;
  cam.polygon(ctx, foam, null, PALETTE.foam);
}

function drawRunway(ctx, cam, flight, time) {
  const { x, zNear, zFar, halfWidth, altitude } = RUNWAY;
  const y = altitude + 0.6;
  cam.polygon(ctx, [
    { x: x - halfWidth - 7, y: y - 0.4, z: zNear - 16 },
    { x: x + halfWidth + 7, y: y - 0.4, z: zNear - 16 },
    { x: x + halfWidth + 7, y: y - 0.4, z: zFar + 16 },
    { x: x - halfWidth - 7, y: y - 0.4, z: zFar + 16 },
  ], '#7d8a5a');
  cam.polygon(ctx, [
    { x: x - halfWidth, y, z: zNear },
    { x: x + halfWidth, y, z: zNear },
    { x: x + halfWidth, y, z: zFar },
    { x: x - halfWidth, y, z: zFar },
  ], PALETTE.runway);
  // Threshold piano keys, centreline dashes and edge lights.
  for (let i = -2; i <= 2; i += 1) {
    cam.polygon(ctx, [
      { x: x + i * 9 - 2.6, y: y + 0.2, z: zNear + 6 },
      { x: x + i * 9 + 2.6, y: y + 0.2, z: zNear + 6 },
      { x: x + i * 9 + 2.6, y: y + 0.2, z: zNear + 46 },
      { x: x + i * 9 - 2.6, y: y + 0.2, z: zNear + 46 },
    ], PALETTE.runwayLine);
  }
  for (let z = zNear + 70; z < zFar - 30; z += 62) {
    cam.polygon(ctx, [
      { x: x - 1.8, y: y + 0.2, z },
      { x: x + 1.8, y: y + 0.2, z },
      { x: x + 1.8, y: y + 0.2, z: z + 34 },
      { x: x - 1.8, y: y + 0.2, z: z + 34 },
    ], PALETTE.runwayLine);
  }
  for (let z = zNear; z <= zFar; z += 50) {
    for (const side of [-1, 1]) {
      const p = cam.project(x + side * (halfWidth + 3), y + 1.6, z);
      if (!p) continue;
      const blink = 0.65 + 0.35 * Math.sin(time * 4 + z * 0.05);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, 2.6 * p.scale), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,214,110,${blink})`;
      ctx.fill();
    }
  }
  // PAPI-style approach lights: two red, two white when on the glide path.
  const onPath = Math.abs(flight.x - x) < 60 && flight.z < zNear && flight.y > altitude + 18 && flight.y < altitude + 130;
  for (let i = 0; i < 4; i += 1) {
    const p = cam.project(x - halfWidth - 14 - i * 7, y + 2, zNear + 30);
    if (!p) continue;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1.6, 3 * p.scale), 0, Math.PI * 2);
    ctx.fillStyle = onPath && i < 2 ? '#ff5a4e' : '#fff6da';
    ctx.fill();
  }
}

function drawTreesAndHouses(ctx, cam) {
  const sortedTrees = TREES
    .map((t) => ({ t, d: Math.hypot(t.x - cam.x, t.z - cam.z) }))
    .filter((e) => e.d < 2400)
    .sort((a, b) => b.d - a.d);
  for (const { t } of sortedTrees) {
    const base = cam.project(t.x, t.y, t.z);
    const top = cam.project(t.x + t.lean * t.h, t.y + t.h, t.z);
    if (!base || !top) continue;
    const w = Math.max(1.5, t.h * 0.34 * base.scale);
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(base.x - w, base.y);
    ctx.lineTo(base.x + w, base.y);
    ctx.closePath();
    ctx.fillStyle = PALETTE.tree;
    ctx.fill();
  }
  const sortedHouses = HOUSES
    .map((h) => ({ h, d: Math.hypot(h.x - cam.x, h.z - cam.z) }))
    .filter((e) => e.d < 2600)
    .sort((a, b) => b.d - a.d);
  for (const { h } of sortedHouses) {
    const hw = h.w / 2;
    cam.polygon(ctx, [
      { x: h.x - hw, y: h.y, z: h.z - hw },
      { x: h.x + hw, y: h.y, z: h.z - hw },
      { x: h.x + hw, y: h.y + h.h, z: h.z - hw },
      { x: h.x - hw, y: h.y + h.h, z: h.z - hw },
    ], '#f3e5cf');
    cam.polygon(ctx, [
      { x: h.x - hw - 3, y: h.y + h.h, z: h.z - hw - 3 },
      { x: h.x + hw + 3, y: h.y + h.h, z: h.z - hw - 3 },
      { x: h.x, y: h.y + h.h + h.w * 0.34, z: h.z },
    ], h.roof);
    if (h.lit) {
      const win = cam.project(h.x, h.y + h.h * 0.45, h.z - hw - 0.5);
      if (win) {
        ctx.fillStyle = 'rgba(255,214,110,0.95)';
        const s = Math.max(1.5, 4 * win.scale);
        ctx.fillRect(win.x - s / 2, win.y - s / 2, s, s);
      }
    }
  }
  // Lighthouse with a sweeping beam.
  const lh = LIGHTHOUSE;
  const base = cam.project(lh.x, lh.y, lh.z);
  const top = cam.project(lh.x, lh.y + lh.h, lh.z);
  if (base && top) {
    const w = Math.max(2, 9 * base.scale);
    for (let i = 0; i < 4; i += 1) {
      const y0 = base.y + (top.y - base.y) * (i / 4);
      const y1 = base.y + (top.y - base.y) * ((i + 1) / 4);
      ctx.fillStyle = i % 2 ? '#e8543f' : '#fff6e8';
      ctx.fillRect(base.x - w * (1 - i * 0.12), y1, w * 2 * (1 - i * 0.12), y0 - y1);
    }
    ctx.beginPath();
    ctx.arc(top.x, top.y - 3, Math.max(2, 5 * base.scale), 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a3';
    ctx.fill();
  }
}

function drawRings(ctx, cam, flight, time) {
  RINGS.forEach((ring, i) => {
    const prev = RINGS[i - 1] || { x: RUNWAY.x, z: -1150 };
    let nx = ring.x - prev.x;
    let nz = ring.z - prev.z;
    const len = Math.hypot(nx, nz) || 1;
    nx /= len; nz /= len;
    const rx = nz;
    const rz = -nx;
    const points = [];
    for (let s = 0; s <= 36; s += 1) {
      const a = (s / 36) * Math.PI * 2;
      points.push({
        x: ring.x + rx * Math.cos(a) * 34,
        y: ring.y + Math.sin(a) * 34,
        z: ring.z + rz * Math.cos(a) * 34,
      });
    }
    const isNext = flight.mission.id === 'rings' && i === flight.ringIndex;
    const done = flight.mission.id === 'rings' && i < flight.ringIndex;
    const centre = cam.project(ring.x, ring.y, ring.z);
    if (!centre || centre.z > 3400) return;
    ctx.lineJoin = 'round';
    const passes = isNext
      ? [[16, 'rgba(255,160,40,0.30)'], [7, PALETTE.ringNext], [2.5, '#fff6da']]
      : [[5, done ? PALETTE.ringDone : PALETTE.ringTodo]];
    for (const [width, style] of passes) {
      ctx.beginPath();
      let started = false;
      for (const p of points) {
        const s = cam.project(p.x, p.y, p.z);
        if (!s) { started = false; continue; }
        if (!started) { ctx.moveTo(s.x, s.y); started = true; }
        else ctx.lineTo(s.x, s.y);
      }
      ctx.strokeStyle = style;
      ctx.lineWidth = Math.max(1.2, width * centre.scale * (isNext ? 1 + 0.12 * Math.sin(time * 5) : 1));
      ctx.stroke();
    }
    // Pylons of light under the next ring so it reads from miles away.
    if (isNext) {
      cam.line(ctx, { x: ring.x, y: Math.max(0, terrainHeight(ring.x, ring.z)), z: ring.z },
        { x: ring.x, y: ring.y - 34, z: ring.z }, 'rgba(255,201,60,0.35)', 3);
    }
  });
}

function drawPadsAndCrates(ctx, cam, flight, time) {
  PADS.forEach((pad, i) => {
    const done = flight.padsHit.has(i);
    const points = [];
    for (let s = 0; s < 28; s += 1) {
      const a = (s / 28) * Math.PI * 2;
      points.push({ x: pad.x + Math.cos(a) * 62, y: pad.y + 1.2, z: pad.z + Math.sin(a) * 62 });
    }
    cam.polygon(ctx, points, done ? 'rgba(94,224,138,0.35)' : 'rgba(255,122,89,0.38)');
    ctx.lineWidth = 3;
    cam.polygon(ctx, points, null, done ? PALETTE.green : PALETTE.pad);
    if (!done && flight.mission.id === 'cargo') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.4 + i);
      cam.line(ctx, { x: pad.x, y: pad.y, z: pad.z }, { x: pad.x, y: pad.y + 190, z: pad.z },
        `rgba(255,150,90,${0.25 + pulse * 0.4})`, 4);
    }
  });
  for (const crate of flight.crates) {
    const p = cam.project(crate.x, crate.y, crate.z);
    if (!p) continue;
    const s = Math.max(3, 11 * p.scale);
    if (!crate.landed) {
      // Parachute canopy above the crate.
      ctx.beginPath();
      ctx.arc(p.x, p.y - s * 1.7, s * 1.25, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = crate.hit ? PALETTE.green : '#ffd166';
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,40,50,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - s * 1.2, p.y - s * 1.7);
      ctx.lineTo(p.x, p.y - s * 0.4);
      ctx.moveTo(p.x + s * 1.2, p.y - s * 1.7);
      ctx.lineTo(p.x, p.y - s * 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = '#a9743f';
    ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 0.85);
    ctx.strokeStyle = '#6b4a2f';
    ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s * 0.85);
  }
}

function drawClouds(ctx, cam, flight, time) {
  const sorted = CLOUDS
    .map((c) => ({ c, d: Math.hypot(c.x - cam.x, c.z - cam.z) }))
    .filter((e) => e.d < 3600 && e.d > 240)
    .sort((a, b) => b.d - a.d);
  for (const { c } of sorted) {
    const drift = Math.sin(time * 0.05 + c.seed) * 18;
    for (let i = 0; i < c.puffs; i += 1) {
      const a = c.seed + i * 2.4;
      const px = c.x + drift + Math.cos(a) * c.r * 0.42;
      const pz = c.z + Math.sin(a) * c.r * 0.3;
      const py = c.y + Math.sin(a * 1.7) * 14;
      const p = cam.project(px, py, pz);
      if (!p) continue;
      const r = Math.max(5, c.r * 0.34 * p.scale);
      const grad = ctx.createRadialGradient(p.x, p.y - r * 0.25, r * 0.1, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(255,252,246,0.78)');
      grad.addColorStop(0.7, 'rgba(250,240,228,0.38)');
      grad.addColorStop(1, 'rgba(250,240,228,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.35, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  void flight;
}

function drawTrailAndShadow(ctx, cam, flight) {
  // Wingtip smoke ribbon.
  flight.trail.forEach((point, i) => {
    if (i % 2) return;
    const p = cam.project(point.x, point.y - 2, point.z);
    if (!p) return;
    const fade = i / flight.trail.length;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, 5 * p.scale * fade), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${fade * 0.30})`;
    ctx.fill();
  });
  // Ground shadow: the pilot's height cue over land and sea.
  const ground = Math.max(0, terrainHeight(flight.x, flight.z));
  const shadow = cam.project(flight.x + 14, ground + 0.8, flight.z - 10);
  if (shadow && flight.y - ground < 330) {
    const r = Math.max(4, 30 * shadow.scale);
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, r * 1.5, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(10,30,45,${0.34 * (1 - (flight.y - ground) / 360)})`;
    ctx.fill();
  }
}

/** The courier plane from chase view: built, striped, lit, gear and all. */
export function drawPlane(ctx, flight, time) {
  const cx = FIELD.width / 2;
  const cy = FIELD.height * 0.565 - flight.pitch * 46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(flight.bank * 0.92);
  ctx.scale(1.06, 0.8);
  const bob = Math.sin(time * 9) * 1.1 * (0.4 + flight.throttle);
  ctx.translate(0, bob);

  // Propeller blur disc at the nose (seen edge-on from behind, a shimmering arc).
  ctx.beginPath();
  ctx.ellipse(0, -64, 46, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(230,240,248,${0.16 + flight.throttle * 0.22})`;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,80,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Main wing with ailerons and cream tips.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 16, -8);
    ctx.lineTo(side * 196, 12);
    ctx.lineTo(side * 206, 30);
    ctx.lineTo(side * 150, 34);
    ctx.lineTo(side * 18, 24);
    ctx.closePath();
    ctx.fillStyle = PALETTE.planeWing;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,50,10,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(side * 168, 16);
    ctx.lineTo(side * 206, 30);
    ctx.lineTo(side * 150, 34);
    ctx.lineTo(side * 132, 26);
    ctx.closePath();
    ctx.fillStyle = PALETTE.planeCream;
    ctx.fill();
    // Aileron hinge line.
    ctx.beginPath();
    ctx.moveTo(side * 60, 22);
    ctx.lineTo(side * 168, 30);
    ctx.strokeStyle = 'rgba(90,50,10,0.5)';
    ctx.stroke();
  };
  wing(-1);
  wing(1);

  // Fuselage: tapered body, cream belly stripe, riveted tail cone.
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.bezierCurveTo(27, -70, 34, -34, 30, 6);
  ctx.bezierCurveTo(27, 44, 16, 74, 0, 88);
  ctx.bezierCurveTo(-16, 74, -27, 44, -30, 6);
  ctx.bezierCurveTo(-34, -34, -27, -70, 0, -78);
  ctx.closePath();
  const bodyGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, '#b23a2a');
  bodyGrad.addColorStop(0.5, PALETTE.planeBody);
  bodyGrad.addColorStop(1, '#c94a36');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,25,15,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-29, 18);
  ctx.quadraticCurveTo(0, 30, 29, 18);
  ctx.lineTo(26, 34);
  ctx.quadraticCurveTo(0, 46, -26, 34);
  ctx.closePath();
  ctx.fillStyle = PALETTE.planeCream;
  ctx.fill();

  // Canopy with a sun glint, and the pilot's helmet inside.
  ctx.beginPath();
  ctx.ellipse(0, -38, 14, 21, 0, 0, Math.PI * 2);
  const canopyGrad = ctx.createLinearGradient(-17, -60, 17, -8);
  canopyGrad.addColorStop(0, '#e8f8ff');
  canopyGrad.addColorStop(0.55, PALETTE.canopy);
  canopyGrad.addColorStop(1, '#5d9ec4');
  ctx.fillStyle = canopyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,60,80,0.6)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -36, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#f7b733';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-6, -46, 5, 11, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fill();

  // Tailplane and fin with the courier sunburst.
  ctx.beginPath();
  ctx.moveTo(-72, 78);
  ctx.lineTo(72, 78);
  ctx.lineTo(58, 94);
  ctx.lineTo(-58, 94);
  ctx.closePath();
  ctx.fillStyle = PALETTE.planeWing;
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,10,0.45)';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.lineTo(13, 86);
  ctx.lineTo(-13, 86);
  ctx.closePath();
  ctx.fillStyle = PALETTE.planeBody;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 66, 8, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.amber;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 66, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#fff6da';
  ctx.fill();

  // Landing gear, when it is down.
  if (flight.gearDown) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 20, 30);
      ctx.lineTo(side * 34, 62);
      ctx.strokeStyle = '#39424c';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(side * 36, 70, 10, 13, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#22282f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * 36, 70, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#cfd8de';
      ctx.fill();
    }
  }

  // Navigation lights: red left, green right, white strobe on the tail.
  const strobe = (time % 1.1) < 0.07;
  const light = (x, y, colour, r) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  };
  light(-203, 27, '#ff4b3e', 5);
  light(203, 27, '#37e08a', 5);
  if (strobe) light(0, 92, '#ffffff', 6);
  ctx.restore();
}

/** Draw the whole 3D scene (HUD and menus live in hud.js). */
export function drawScene(ctx, flight, time) {
  const cam = new Camera(flight);
  drawSky(ctx, flight, time);
  drawSea(ctx, cam, flight, time);
  const islands = [...ISLANDS].sort((a, b) =>
    Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z));
  for (const island of islands) drawIsland(ctx, cam, island);
  drawRunway(ctx, cam, flight, time);
  drawTreesAndHouses(ctx, cam);
  drawPadsAndCrates(ctx, cam, flight, time);
  drawRings(ctx, cam, flight, time);
  drawTrailAndShadow(ctx, cam, flight);
  drawClouds(ctx, cam, flight, time);
  drawPlane(ctx, flight, time);
  if (flight.inCloud) {
    ctx.fillStyle = 'rgba(248,244,238,0.42)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }
  return cam;
}
