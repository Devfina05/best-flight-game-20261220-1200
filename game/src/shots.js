// Screenshot scenes behind ?shot=cover|rings|landing|debrief. Each one puts
// the real flight model in a representative moment — on final approach, in a
// banked turn between rings — then flies it forward a few seconds with a
// simple autopilot, so the frame is what playing the game really looks like.

import { STEP } from './config.js';
import { RINGS, RUNWAY } from './world.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Steer toward a point: bank for heading, pitch for altitude, throttle held. */
export function autopilot(flight, target, targetAltitude, throttle = 0.66) {
  const wanted = Math.atan2(target.x - flight.x, target.z - flight.z);
  let rel = wanted - flight.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  const roll = clamp(rel * 1.7, -1, 1);
  const altitudeError = targetAltitude - flight.y;
  const pitch = clamp(altitudeError * 0.006 - flight.verticalSpeed * 0.012, -0.8, 0.8);
  return {
    pitch,
    roll,
    throttle: clamp((throttle - flight.throttle) * 4, -1, 1),
    drop: false,
  };
}

function flySeconds(flight, seconds, target, altitude, throttle) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    flight.step(STEP, autopilot(flight, target, altitude, throttle));
    if (flight.finished) break;
  }
}

/**
 * Stage the named scene on `flight` (already reset by main) and return the
 * screen main should show: 'play' or 'debrief'.
 */
export function stageShot(name, flight) {
  if (name === 'rings') {
    flight.reset(0);
    flight.x = -695; flight.y = 258; flight.z = 875;
    flight.heading = -1.92; flight.bank = -0.5; flight.speed = 74;
    flight.throttle = 0.78; flight.done = 2; flight.ringIndex = 2;
    flight.score = 1450; flight.fuel = 81; flight.time = 64;
    flight.message = 'Through the ring +300 — 2/8';
    flight.messageTime = 9;
    flySeconds(flight, 1.6, RINGS[2], RINGS[2].y, 0.78);
    flight.bank = -0.52;
    return 'play';
  }
  if (name === 'landing') {
    flight.reset(2);
    flight.x = RUNWAY.x - 105; flight.y = 92; flight.z = -790;
    flight.heading = 0.05; flight.speed = 47; flight.throttle = 0.34;
    flight.gearDown = true; flight.fuel = 57; flight.time = 96;
    flight.message = 'On final — gear down, 91 kt, runway 36 ahead';
    flight.messageTime = 9;
    flySeconds(flight, 2.2, { x: RUNWAY.x, z: -180 }, 92, 0.34);
    return 'play';
  }
  if (name === 'debrief') {
    flight.reset(0);
    flight.x = 240; flight.y = 205; flight.z = 260;
    flight.heading = 0.5; flight.bank = 0.34; flight.speed = 66;
    flight.done = 8; flight.ringIndex = 8; flight.score = 3900;
    flight.fuel = 63; flight.hull = 100; flight.time = 138;
    flySeconds(flight, 1.2, { x: RUNWAY.x, z: -180 }, 205, 0.62);
    flight.finish(true, 'All eight rings threaded. Textbook courier work.');
    return 'debrief';
  }
  // cover: northbound over Ember Home, first gold ring dead ahead, the lit
  // runway below-left and the whole archipelago opening up beyond.
  flight.reset(0);
  flight.x = -25; flight.y = 166; flight.z = 235;
  flight.heading = 0.48; flight.bank = 0.2; flight.speed = 68;
  flight.throttle = 0.7; flight.fuel = 94; flight.time = 18;
  flight.score = 0;
  flight.message = 'Thread all 8 sky-rings — gold ring is next';
  flight.messageTime = 9;
  flySeconds(flight, 1.4, RINGS[0], RINGS[0].y, 0.7);
  return 'play';
}
