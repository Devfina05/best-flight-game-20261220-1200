// Ember Isles Sky Courier — entry point. Owns the canvas, the screen state
// machine (title demo flight, play, pause, debrief), the fixed-step loop and
// the wiring between input, flight model, renderer, HUD and sound.

import { BEST_KEY, FIELD, STEP } from './config.js';
import {
  EVENT_CRASH, EVENT_DROP_HIT, EVENT_DROP_MISS, EVENT_RING, EVENT_WARN, EVENT_WIN, Flight,
} from './flight.js';
import { drawDebrief, drawHud, drawPaused, drawTitle } from './hud.js';
import { Input } from './input.js';
import { drawScene } from './render.js';
import { autopilot, stageShot } from './shots.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = new Input(canvas);
const audio = new FlightAudio();
const flight = new Flight();

let screen = 'title';            // title | play | pause | debrief
let missionIndex = 0;
let best = Number(localStorage.getItem(BEST_KEY) || 0);
let accumulator = 0;
let lastTimestamp = performance.now();
let elapsed = 0;
let warnCooldown = 0;

// Screenshot scenes: ?shot=cover|rings|landing|debrief freezes a staged,
// honestly-flown frame for the dossier pictures.
const shotName = new URLSearchParams(location.search).get('shot');
const staged = shotName ? stageShot(shotName, flight) : null;
if (staged) screen = staged;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function startMission(index) {
  missionIndex = index;
  flight.reset(index);
  screen = 'play';
  audio.start();
  status.textContent = `${flight.mission.name}. ${flight.mission.brief}`;
}

function toTitle() {
  flight.reset(0);
  flight.x = -520; flight.y = 240; flight.z = -620;
  flight.heading = 0.7; flight.speed = 64; flight.throttle = 0.66;
  flight.message = '';
  flight.messageTime = 0;
  screen = 'title';
}
if (!staged) toTitle();

function handleKeys() {
  if (input.wasPressed('m')) {
    const muted = audio.toggleMute();
    status.textContent = muted ? 'Sound muted' : 'Sound on';
  }
  if (screen === 'title') {
    if (input.wasPressed('1')) startMission(0);
    else if (input.wasPressed('2')) startMission(1);
    else if (input.wasPressed('3')) startMission(2);
    else if (input.click) {
      // Mission cards on the title screen.
      for (let i = 0; i < 3; i += 1) {
        const y = 252 + i * 74;
        if (input.click.x >= 350 && input.click.x <= 930 && Math.abs(input.click.y - y) <= 31) {
          startMission(i);
          break;
        }
      }
    }
    return;
  }
  if (input.wasPressed('escape')) { toTitle(); return; }
  if (input.wasPressed('1')) { startMission(0); return; }
  if (input.wasPressed('2')) { startMission(1); return; }
  if (input.wasPressed('3')) { startMission(2); return; }
  if (input.wasPressed('r')) { startMission(missionIndex); return; }
  if (screen === 'play' && input.wasPressed('p')) screen = 'pause';
  else if (screen === 'pause' && input.wasPressed('p')) screen = 'play';
  if (screen === 'play' && input.wasPressed('g')) {
    flight.gearDown = !flight.gearDown;
    flight.message = flight.gearDown ? 'Gear down — three greens' : 'Gear up';
    flight.messageTime = 2;
    audio.tone(flight.gearDown ? 520 : 392, 0, 0.22, 'triangle', 0.16);
  }
}

function stepSimulation(dt) {
  if (screen === 'title') {
    // Demo flight: a lazy circuit of Ember Home behind the title card.
    const angle = elapsed * 0.045;
    const target = { x: Math.sin(angle) * 900, z: Math.cos(angle) * 900 };
    flight.step(dt, autopilot(flight, target, 235, 0.64));
    flight.fuel = 100;
    flight.hull = 100;
    if (flight.finished) toTitle();
    return;
  }
  if (screen !== 'play') return;
  const events = flight.step(dt, input.controls());
  if (events & EVENT_RING) audio.ring();
  if (events & EVENT_DROP_HIT) audio.dropHit();
  if (events & EVENT_DROP_MISS) audio.dropMiss();
  if ((events & EVENT_WARN) && warnCooldown <= 0) {
    audio.warn();
    warnCooldown = 2.2;
  }
  if (events & (EVENT_WIN | EVENT_CRASH)) {
    if (flight.won) audio.win();
    else audio.crash();
    if (flight.score > best) {
      best = flight.score;
      localStorage.setItem(BEST_KEY, String(best));
    }
    status.textContent = `${flight.verdict} Score ${flight.score}.`;
    screen = 'debrief';
  }
}

function frame(timestamp) {
  requestAnimationFrame(frame);
  const frameDt = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  if (!staged) {
    elapsed += frameDt;
    warnCooldown = Math.max(0, warnCooldown - frameDt);
    handleKeys();
    accumulator += frameDt;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      stepSimulation(STEP);
      accumulator -= STEP;
      guard += 1;
    }
    if (guard === 8) accumulator = 0;
    input.endFrame();
  }
  audio.update(flight, screen === 'play' || screen === 'title');

  // Letterbox the fixed 1280x720 logical field into the window.
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const offsetX = (canvas.width - FIELD.width * scale) / 2;
  const offsetY = (canvas.height - FIELD.height * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b2239';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  ctx.beginPath();
  ctx.rect(0, 0, FIELD.width, FIELD.height);
  ctx.clip();

  const time = staged ? 12.5 : elapsed;
  const cam = drawScene(ctx, flight, time);
  void cam;
  if (screen === 'play' || screen === 'pause') drawHud(ctx, flight, cam, time);
  if (screen === 'title') drawTitle(ctx, best, time);
  if (screen === 'pause') drawPaused(ctx);
  if (screen === 'debrief') drawDebrief(ctx, flight, best);
}
requestAnimationFrame(frame);

// A handle for automated play-testing in a headless browser.
window.__courier = { flight, startMission, get screen() { return screen; } };
