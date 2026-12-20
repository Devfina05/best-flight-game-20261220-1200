// The flight model and mission rules: throttle, pitch, banked turns, stall,
// fuel, hull damage, ring threading, cargo drops and the landing judgement.
// Pure simulation — no canvas here — so the screenshot scenes can fly the same
// rules forward with an autopilot and land on an honest frame.

import { MISSIONS, PLANE, WORLD } from './config.js';
import { CLOUDS, PADS, RINGS, RUNWAY, onRunway, terrainHeight, windAt } from './world.js';

export const EVENT_RING = 1;
export const EVENT_DROP_HIT = 2;
export const EVENT_DROP_MISS = 4;
export const EVENT_CRASH = 8;
export const EVENT_WIN = 16;
export const EVENT_WARN = 32;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Flight {
  constructor() {
    this.reset(0);
  }

  reset(missionIndex) {
    this.mission = MISSIONS[missionIndex];
    this.missionIndex = missionIndex;
    // Every sortie starts airborne south of Ember Home, runway ahead-left,
    // first ring / first pad out over the water to the north.
    this.x = 120;
    this.y = PLANE.startAltitude;
    this.z = -1150;
    this.heading = 0;              // radians, 0 = north, clockwise from above
    this.pitch = 0.02;             // radians, positive = nose up
    this.bank = 0;                 // radians, positive = right wing down
    this.speed = PLANE.cruiseSpeed;
    this.throttle = 0.62;
    this.verticalSpeed = 0;
    this.fuel = PLANE.startFuel;
    this.hull = PLANE.startHull;
    this.gearDown = missionIndex === 2;
    this.time = 0;
    this.score = 0;
    this.done = 0;                 // rings threaded / pads supplied / landed
    this.ringIndex = 0;
    this.padsHit = new Set();
    this.crates = [];              // falling / landed cargo
    this.cratesLeft = 9;
    this.dropCooldown = 0;
    this.stalled = false;
    this.inCloud = false;
    this.warning = '';
    this.warningTime = 0;
    this.finished = false;
    this.won = false;
    this.verdict = '';
    this.touchdown = null;         // landing report card
    this.message = this.mission.brief;
    this.messageTime = 7;
    this.trail = [];               // recent positions, for the smoke ribbon
    this.prevRingSide = null;
    return this;
  }

  get headingDeg() {
    return ((this.heading * 180) / Math.PI % 360 + 360) % 360;
  }

  get knots() {
    return this.speed * 1.944;
  }

  get altitudeFt() {
    return this.y * 3.281;
  }

  /** The current objective point, for the HUD marker and minimap. */
  objective() {
    if (this.mission.id === 'rings') {
      const ring = RINGS[Math.min(this.ringIndex, RINGS.length - 1)];
      return { ...ring, label: `RING ${Math.min(this.ringIndex + 1, RINGS.length)}/${RINGS.length}` };
    }
    if (this.mission.id === 'cargo') {
      const pad = PADS.find((p, i) => !this.padsHit.has(i)) || PADS[0];
      return { x: pad.x, y: pad.y + 30, z: pad.z, label: pad.name.toUpperCase() };
    }
    return { x: RUNWAY.x, y: RUNWAY.altitude + 20, z: -180, label: 'EMBER RUNWAY 36' };
  }

  distanceToObjective() {
    const o = this.objective();
    return Math.hypot(o.x - this.x, o.z - this.z);
  }

  warn(text) {
    if (this.warning !== text) {
      this.warning = text;
      this.warningTime = 2.6;
      return EVENT_WARN;
    }
    this.warningTime = Math.max(this.warningTime, 0.6);
    return 0;
  }

  /**
   * Advance one fixed step. `input` is { pitch, roll, throttle, drop } with
   * pitch/roll/throttle in -1..1. Returns a bitmask of EVENT_* flags.
   */
  step(dt, input) {
    if (this.finished) return 0;
    let events = 0;
    this.time += dt;
    this.messageTime = Math.max(0, this.messageTime - dt);
    this.warningTime = Math.max(0, this.warningTime - dt);
    if (this.warningTime === 0) this.warning = '';
    this.dropCooldown = Math.max(0, this.dropCooldown - dt);

    // --- controls ---------------------------------------------------------
    this.throttle = clamp(this.throttle + input.throttle * PLANE.throttleRate * dt, 0, 1);
    if (this.fuel <= 0) this.throttle = 0;
    const authority = clamp(this.speed / PLANE.cruiseSpeed, 0.35, 1.25);
    this.pitch = clamp(this.pitch + input.pitch * PLANE.pitchRate * authority * dt, -0.72, 0.62);
    if (Math.abs(input.pitch) < 0.05) this.pitch *= Math.pow(0.55, dt); // settle to level
    const wantedBank = input.roll * PLANE.maxBank;
    const bankStep = PLANE.rollRate * dt;
    this.bank += clamp(wantedBank - this.bank, -bankStep, bankStep);

    // --- speed, stall, climb ---------------------------------------------
    const thrustSpeed = PLANE.minSpeed + this.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const gravityAlongPath = -Math.sin(this.pitch) * 26;
    this.speed += ((thrustSpeed - this.speed) * 0.35 + gravityAlongPath) * dt;
    this.speed = clamp(this.speed, 8, 138);
    this.stalled = this.speed < PLANE.stallSpeed;
    if (this.stalled) {
      this.pitch = Math.max(-0.55, this.pitch - 0.9 * dt); // nose drops on its own
      events |= this.warn('STALL — nose down, add throttle');
    }
    const liftFactor = this.stalled ? 0.25 : 1;
    this.verticalSpeed = Math.sin(this.pitch) * this.speed * liftFactor
      - (this.stalled ? 9 : 0)
      - Math.max(0, 0.35 - this.throttle) * 7; // glide sink with the throttle shut

    // --- heading and position --------------------------------------------
    const turn = Math.sin(this.bank) * PLANE.turnRate * clamp(this.speed / PLANE.cruiseSpeed, 0.4, 1.5);
    this.heading = wrapAngle(this.heading + turn * dt);
    const wind = windAt(this.time);
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const groundSpeed = Math.cos(this.pitch) * this.speed;
    this.x += (fx * groundSpeed + wind.x) * dt;
    this.z += (fz * groundSpeed + wind.z) * dt;
    this.y += this.verticalSpeed * dt;
    if (this.y > WORLD.cloudCeiling + 160) {
      this.y = WORLD.cloudCeiling + 160;
      events |= this.warn('Service ceiling — descend');
    }
    // Soft boundary: a firm nudge of heading back toward the isles.
    const range = Math.hypot(this.x, this.z);
    if (range > WORLD.bound) {
      const home = Math.atan2(-this.x, -this.z);
      this.heading += wrapAngle(home - this.heading) * 0.5 * dt;
      events |= this.warn('Leaving the Ember Isles — turning home');
    }

    // --- fuel and cloud turbulence ---------------------------------------
    this.fuel = Math.max(0, this.fuel - this.throttle * PLANE.fuelBurn * dt);
    if (this.fuel > 0 && this.fuel < 18) events |= this.warn('LOW FUEL — land or finish soon');
    if (this.fuel <= 0) events |= this.warn('OUT OF FUEL — glide her in');
    this.inCloud = CLOUDS.some((c) => Math.hypot(c.x - this.x, c.z - this.z) < c.r && Math.abs(c.y - this.y) < 55);
    if (this.inCloud) {
      this.bank += Math.sin(this.time * 7.3) * 0.35 * dt;
      this.pitch += Math.cos(this.time * 5.9) * 0.12 * dt;
    }

    // Smoke ribbon for the renderer.
    this.trail.push({ x: this.x, y: this.y, z: this.z });
    if (this.trail.length > 90) this.trail.shift();

    events |= this.updateCargo(dt, input);
    events |= this.checkObjectives(dt);
    events |= this.checkGround();
    return events;
  }

  updateCargo(dt, input) {
    let events = 0;
    if (input.drop && this.mission.id === 'cargo' && this.dropCooldown === 0 && this.cratesLeft > 0) {
      this.cratesLeft -= 1;
      this.dropCooldown = 0.9;
      this.crates.push({
        x: this.x, y: this.y - 4, z: this.z,
        vx: Math.sin(this.heading) * this.speed * 0.92,
        vy: this.verticalSpeed,
        vz: Math.cos(this.heading) * this.speed * 0.92,
        landed: false, hit: false, sway: Math.random() * 6.28,
      });
      this.message = `Crate away — ${this.cratesLeft} left in the hold`;
      this.messageTime = 2.5;
    }
    for (const crate of this.crates) {
      if (crate.landed) continue;
      crate.vy = Math.max(-16, crate.vy - 22 * dt);       // parachute opens
      crate.vx *= Math.pow(0.35, dt);
      crate.vz *= Math.pow(0.35, dt);
      const wind = windAt(this.time);
      crate.x += (crate.vx + wind.x * 0.7) * dt;
      crate.z += (crate.vz + wind.z * 0.7) * dt;
      crate.y += crate.vy * dt;
      const ground = Math.max(0, terrainHeight(crate.x, crate.z));
      if (crate.y <= ground + 2) {
        crate.y = ground + 2;
        crate.landed = true;
        let best = -1;
        let bestDist = Infinity;
        PADS.forEach((pad, i) => {
          const d = Math.hypot(pad.x - crate.x, pad.z - crate.z);
          if (d < bestDist) { bestDist = d; best = i; }
        });
        if (bestDist <= WORLD.dropRadius && !this.padsHit.has(best)) {
          crate.hit = true;
          this.padsHit.add(best);
          this.done += 1;
          const accuracy = Math.round(600 * (1 - bestDist / WORLD.dropRadius)) + 400;
          this.score += accuracy;
          this.message = `${PADS[best].name} supplied! +${accuracy} (${this.done}/${this.mission.goal})`;
          this.messageTime = 4;
          events |= EVENT_DROP_HIT;
          if (this.done >= this.mission.goal) events |= this.finish(true, 'Every island supplied. The kettle is on.');
        } else {
          this.message = bestDist <= WORLD.dropRadius
            ? 'That pad already has its crate.'
            : `Crate down ${Math.round(bestDist)} m from the pad — lead it less, drop lower.`;
          this.messageTime = 3.5;
          events |= EVENT_DROP_MISS;
        }
      }
    }
    return events;
  }

  checkObjectives() {
    if (this.mission.id !== 'rings' || this.ringIndex >= RINGS.length) return 0;
    const ring = RINGS[this.ringIndex];
    const prev = RINGS[this.ringIndex - 1] || { x: RUNWAY.x, z: -1150 };
    // Ring plane faces the incoming course, so it reads as a circle ahead.
    let nx = ring.x - prev.x;
    let nz = ring.z - prev.z;
    const len = Math.hypot(nx, nz) || 1;
    nx /= len; nz /= len;
    const side = (this.x - ring.x) * nx + (this.z - ring.z) * nz;
    const lateral = Math.hypot(
      this.x - ring.x - side * nx,
      this.z - ring.z - side * nz,
      this.y - ring.y,
    );
    let events = 0;
    if (this.prevRingSide !== null && this.prevRingSide < 0 && side >= 0) {
      if (lateral <= WORLD.ringRadius) {
        const centre = lateral <= WORLD.ringRadius * 0.45;
        const points = centre ? 500 : 300;
        this.score += points;
        this.done += 1;
        this.ringIndex += 1;
        this.prevRingSide = null;
        this.message = centre
          ? `Dead centre! +${points} — ring ${this.done}/${RINGS.length}`
          : `Through the ring +${points} — ${this.done}/${RINGS.length}`;
        this.messageTime = 3.5;
        events |= EVENT_RING;
        if (this.done >= this.mission.goal) {
          events |= this.finish(true, 'All eight rings threaded. Textbook courier work.');
        }
        return events;
      }
      this.message = 'Missed the ring — circle back, gold ring is still next.';
      this.messageTime = 3;
    }
    this.prevRingSide = side;
    return events;
  }

  checkGround() {
    const ground = terrainHeight(this.x, this.z);
    const runwayHere = onRunway(this.x, this.z);
    const floor = runwayHere ? RUNWAY.altitude : Math.max(0, ground);
    if (this.y > floor + 3) return 0;

    // Touchdown judgement, shared by the landing mission and emergencies.
    const sink = -this.verticalSpeed;
    const aligned = Math.abs(wrapAngle(this.heading - RUNWAY.heading)) < 0.35
      || Math.abs(wrapAngle(this.heading - RUNWAY.heading - Math.PI)) < 0.35;
    this.touchdown = {
      knots: Math.round(this.knots),
      sink: Math.round(sink * 3.281 * 60),       // ft/min
      gear: this.gearDown,
      aligned,
      onRunway: runwayHere,
      fuelLeft: Math.round(this.fuel),
    };

    if (runwayHere && this.gearDown && this.knots <= 112 && sink <= 6.5 && aligned && Math.abs(this.bank) < 0.3) {
      this.y = floor + 3;
      const grease = sink <= 2.2 && this.knots <= 88;
      this.score += grease ? 1200 : 800;
      if (this.mission.id === 'landing') {
        this.done = 1;
        return this.finish(true, grease ? 'Greased it. The tower applauds.' : 'Down safe on Ember runway.');
      }
      return this.finish(true, 'Landed at Ember Home. Sortie complete.');
    }

    if (!runwayHere && ground <= 0.5 && this.y <= 3) {
      this.hull = Math.max(0, this.hull - 55);
      return this.finish(false, 'Ditched in the sea. The gulls are unimpressed.');
    }
    if (runwayHere && !this.gearDown) {
      this.hull = Math.max(0, this.hull - 45);
      return this.finish(false, 'Belly landing — the gear lever (G) sends its regards.');
    }
    if (sink > 11 || this.knots > 150 || Math.abs(this.bank) > 0.75) {
      this.hull = 0;
      return this.finish(false, runwayHere ? 'Arrived far too fast. The runway wins.' : 'Flew into the island. Terrain is undefeated.');
    }
    // A rough but survivable arrival on land.
    this.hull = Math.max(0, this.hull - 30);
    return this.finish(false, runwayHere
      ? 'Rough arrival — too fast, too steep, or crooked. Walked away.'
      : 'Forced landing in a field. The crate of jam survived; dignity did not.');
  }

  finish(won, verdict) {
    if (this.finished) return 0;
    this.finished = true;
    this.message = '';
    this.messageTime = 0;
    this.warning = '';
    this.won = won;
    this.verdict = verdict;
    if (won) {
      const timeBonus = Math.max(0, Math.round((this.mission.par - this.time) * 4));
      const fuelBonus = Math.round(this.fuel * 3);
      const hullBonus = Math.round(this.hull * 2);
      this.score += timeBonus + fuelBonus + hullBonus;
      this.bonuses = { timeBonus, fuelBonus, hullBonus };
    } else {
      this.bonuses = { timeBonus: 0, fuelBonus: 0, hullBonus: 0 };
    }
    return won ? EVENT_WIN : EVENT_CRASH;
  }

  /** Star rating for the debrief card. */
  stars() {
    if (!this.won) return 0;
    if (this.score >= 3200) return 3;
    if (this.score >= 1900) return 2;
    return 1;
  }
}
