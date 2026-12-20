// The HUD and screens: lit instruments (artificial horizon, altimeter,
// airspeed dial), altitude / speed / heading readouts, compass tape, minimap,
// objective marker, mission title card, pause and the debrief report.

import { FIELD, FONT, FONT_MONO, MISSIONS, PALETTE } from './config.js';
import { ISLANDS, PADS, RINGS, RUNWAY } from './world.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PALETTE.panel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function text(ctx, value, x, y, size, colour = PALETTE.ink, align = 'left', weight = 700, mono = false) {
  ctx.font = `${weight} ${size}px ${mono ? FONT_MONO : FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
}

function bar(ctx, x, y, w, label, fraction, colour) {
  text(ctx, label, x, y, 13, PALETTE.muted, 'left', 800);
  ctx.beginPath();
  ctx.roundRect(x + 84, y - 7, w, 14, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x + 84, y - 7, Math.max(8, w * clamp(fraction, 0, 1)), 14, 7);
  ctx.fillStyle = colour;
  ctx.fill();
  text(ctx, `${Math.round(clamp(fraction, 0, 1) * 100)}`, x + 92 + w, y, 13, PALETTE.ink, 'left', 800, true);
}

function dial(ctx, cx, cy, r, label, value, max, unit, colour) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#101c28';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,0.75)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (let i = 0; i <= 10; i += 1) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r - 13 : r - 8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    ctx.strokeStyle = i >= 8 ? PALETTE.red : '#e8eef4';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.stroke();
  }
  const frac = clamp(value / max, 0, 1);
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
  ctx.strokeStyle = colour;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#e8eef4';
  ctx.fill();
  text(ctx, label, cx, cy + r + 13, 11, PALETTE.muted, 'center', 800);
  text(ctx, `${Math.round(value)}${unit}`, cx, cy - r * 0.48, 15, PALETTE.ink, 'center', 800, true);
}

function artificialHorizon(ctx, flight, cx, cy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-flight.bank);
  const pitchPx = clamp(flight.pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6238';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#fff6da';
  ctx.fillRect(-r * 1.6, pitchPx - 1.6, r * 3.2, 3.2);
  for (const deg of [-20, -10, 10, 20]) {
    const y = pitchPx - deg * r * 0.028;
    ctx.fillRect(-r * 0.34, y - 1, r * 0.68, 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,220,150,0.8)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx, cy + r * 0.16);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  text(ctx, 'ATTITUDE', cx, cy + r + 13, 11, PALETTE.muted, 'center', 800);
}

function compassTape(ctx, flight) {
  const w = 420;
  const x = FIELD.width / 2 - w / 2;
  const y = 16;
  panel(ctx, x, y, w, 44, 12);
  const heading = flight.headingDeg;
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 4, w - 12, 36, 9);
  ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round((heading + d) / 5) * 5) % 360 + 360) % 360;
    const px = FIELD.width / 2 + d * 3.4;
    const major = deg % 45 === 0;
    ctx.fillStyle = major ? PALETTE.amber : 'rgba(230,240,248,0.65)';
    ctx.fillRect(px - 1, y + (major ? 22 : 28), 2, major ? 13 : 8);
    if (major) text(ctx, names[deg], px, y + 14, 17, PALETTE.amber, 'center', 900);
    else if (deg % 30 === 0) text(ctx, String(deg / 10).padStart(2, '0'), px, y + 14, 12, PALETTE.muted, 'center', 700, true);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(FIELD.width / 2 - 8, y + 2);
  ctx.lineTo(FIELD.width / 2 + 8, y + 2);
  ctx.lineTo(FIELD.width / 2, y + 13);
  ctx.closePath();
  ctx.fillStyle = PALETTE.red;
  ctx.fill();
}

function minimap(ctx, flight, time) {
  const size = 172;
  const x = FIELD.width - size - 18;
  const y = 76;
  panel(ctx, x, y, size, size, 16);
  const scale = size / 4600;
  const mx = (wx) => x + size / 2 + wx * scale;
  const my = (wz) => y + size / 2 - wz * scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 4, size - 8, size - 8, 13);
  ctx.clip();
  ctx.fillStyle = '#17597e';
  ctx.fillRect(x, y, size, size);
  for (const island of ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(mx(island.x), my(island.z), island.rx * scale, island.rz * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = island.peak > 110 ? '#7d8a5a' : '#5da653';
    ctx.fill();
  }
  ctx.fillStyle = '#f5f2e4';
  ctx.fillRect(mx(RUNWAY.x) - 2, my(RUNWAY.zFar), 4, (RUNWAY.zFar - RUNWAY.zNear) * scale);
  if (flight.mission.id === 'rings') {
    RINGS.forEach((ring, i) => {
      ctx.beginPath();
      ctx.arc(mx(ring.x), my(ring.z), i === flight.ringIndex ? 6 + Math.sin(time * 5) * 1.6 : 4, 0, Math.PI * 2);
      ctx.strokeStyle = i < flight.ringIndex ? PALETTE.green : i === flight.ringIndex ? PALETTE.amber : PALETTE.cyan;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    });
  }
  if (flight.mission.id === 'cargo') {
    PADS.forEach((pad, i) => {
      ctx.beginPath();
      ctx.arc(mx(pad.x), my(pad.z), 5, 0, Math.PI * 2);
      ctx.fillStyle = flight.padsHit.has(i) ? PALETTE.green : PALETTE.pad;
      ctx.fill();
    });
  }
  // The plane as a heading arrow.
  ctx.save();
  ctx.translate(mx(flight.x), my(flight.z));
  ctx.rotate(flight.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(6, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = PALETTE.red;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'EMBER ISLES', x + size / 2, y + size - 13, 11, PALETTE.ink, 'center', 900);
}

function objectiveMarker(ctx, flight, cam, time) {
  const objective = flight.objective();
  const p = cam.project(objective.x, objective.y, objective.z);
  const distance = Math.round(flight.distanceToObjective());
  let x;
  let y;
  let offscreen = false;
  if (p && p.x > 70 && p.x < FIELD.width - 70 && p.y > 90 && p.y < FIELD.height - 190) {
    x = p.x; y = p.y;
  } else {
    // Clamp to the edge with a bearing arrow when the goal is out of frame.
    offscreen = true;
    const bearing = Math.atan2(objective.x - flight.x, objective.z - flight.z);
    let rel = bearing - flight.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    x = clamp(FIELD.width / 2 + Math.sin(rel) * 520, 90, FIELD.width - 90);
    y = clamp(FIELD.height * 0.4 - Math.cos(rel) * 150, 120, FIELD.height - 240);
  }
  const pulse = 1 + 0.14 * Math.sin(time * 5);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = PALETTE.amber;
  ctx.lineWidth = 3.4;
  const s = 17 * pulse;
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.amber;
  ctx.fill();
  const label = `${objective.label} · ${distance} m`;
  ctx.font = `800 16px ${FONT}`;
  const w = ctx.measureText(label).width + 24;
  panel(ctx, x - w / 2, y - 52, w, 30, 9);
  text(ctx, label, x, y - 37, 16, PALETTE.amber, 'center', 800);
  void offscreen;
}

/** In-flight HUD: readouts, compass, minimap, instruments, warnings. */
export function drawHud(ctx, flight, cam, time) {
  compassTape(ctx, flight);
  // Top-left flight data block: altitude, speed, heading, vertical speed.
  panel(ctx, 18, 16, 252, 128, 16);
  const rows = [
    ['ALT', `${Math.round(flight.altitudeFt).toLocaleString('en-US')} ft`, PALETTE.cyan],
    ['SPD', `${Math.round(flight.knots)} kt`, flight.stalled ? PALETTE.red : PALETTE.green],
    ['HDG', `${String(Math.round(flight.headingDeg)).padStart(3, '0')}°`, PALETTE.amber],
    ['V/S', `${flight.verticalSpeed >= 0 ? '+' : ''}${Math.round(flight.verticalSpeed * 197)} fpm`, PALETTE.ink],
  ];
  rows.forEach(([label, value, colour], i) => {
    text(ctx, label, 38, 42 + i * 28, 15, PALETTE.muted, 'left', 900);
    text(ctx, value, 252, 42 + i * 28, 21, colour, 'right', 800, true);
  });
  // Top-right score / mission block (minimap sits below it).
  panel(ctx, FIELD.width - 270, 16, 252, 52, 14);
  const mins = Math.floor(flight.time / 60);
  const secs = String(Math.floor(flight.time % 60)).padStart(2, '0');
  text(ctx, flight.mission.name, FIELD.width - 252, 33, 15, PALETTE.amber, 'left', 900);
  text(ctx, `${mins}:${secs}`, FIELD.width - 36, 33, 16, PALETTE.muted, 'right', 800, true);
  text(ctx, flight.mission.id === 'cargo'
    ? `Pads ${flight.done}/${flight.mission.goal} · crates ${flight.cratesLeft}`
    : flight.mission.id === 'rings'
      ? `Rings ${flight.done}/${flight.mission.goal}`
      : 'Land on runway 36',
  FIELD.width - 252, 55, 14.5, PALETTE.muted, 'left', 700);
  text(ctx, `${flight.score.toLocaleString('en-US')} pts`, FIELD.width - 36, 55, 17, PALETTE.ink, 'right', 800, true);
  minimap(ctx, flight, time);
  objectiveMarker(ctx, flight, cam, time);

  // Instrument panel across the bottom, lit like a real cockpit at dusk.
  const panelY = FIELD.height - 132;
  panel(ctx, 150, panelY, FIELD.width - 300, 118, 20);
  artificialHorizon(ctx, flight, 268, panelY + 54, 44);
  dial(ctx, 412, panelY + 54, 44, 'AIRSPEED KT', flight.knots, 260, '', PALETTE.green);
  dial(ctx, 556, panelY + 54, 44, 'ALTIMETER FT', flight.altitudeFt % 10000, 10000, '', PALETTE.cyan);
  bar(ctx, 630, panelY + 26, 168, 'THROTTLE', flight.throttle, PALETTE.amber);
  bar(ctx, 630, panelY + 58, 168, 'FUEL', flight.fuel / 100, flight.fuel < 18 ? PALETTE.red : PALETTE.green);
  bar(ctx, 630, panelY + 90, 168, 'HULL', flight.hull / 100, flight.hull < 40 ? PALETTE.red : PALETTE.cyan);
  // Gear and stall lamps.
  const lamp = (x, label, on, colour) => {
    ctx.beginPath();
    ctx.arc(x, panelY + 34, 11, 0, Math.PI * 2);
    ctx.fillStyle = on ? colour : 'rgba(255,255,255,0.13)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,150,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, label, x, panelY + 58, 12, on ? PALETTE.ink : PALETTE.muted, 'center', 900);
  };
  lamp(1010, 'GEAR', flight.gearDown, PALETTE.green);
  lamp(1072, 'STALL', flight.stalled, PALETTE.red);
  text(ctx, flight.gearDown ? 'DOWN · G' : 'UP · G', 1010, panelY + 80, 12, PALETTE.muted, 'center', 700);
  text(ctx, 'W/S pitch · A/D bank', 1041, panelY + 102, 12.5, PALETTE.muted, 'center', 700);

  if (flight.messageTime > 0 && flight.message) {
    ctx.font = `800 21px ${FONT}`;
    const w = Math.min(FIELD.width - 80, ctx.measureText(flight.message).width + 44);
    panel(ctx, FIELD.width / 2 - w / 2, 78, w, 42, 13);
    text(ctx, flight.message, FIELD.width / 2, 100, 21, PALETTE.ink, 'center', 800);
  }
  if (flight.warning) {
    const blink = 0.72 + 0.28 * Math.sin(time * 9);
    ctx.font = `900 24px ${FONT}`;
    const w = ctx.measureText(flight.warning).width + 48;
    ctx.beginPath();
    ctx.roundRect(FIELD.width / 2 - w / 2, 132, w, 46, 13);
    ctx.fillStyle = `rgba(150,28,20,${blink})`;
    ctx.fill();
    ctx.strokeStyle = '#ffb3a7';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, `⚠ ${flight.warning}`, FIELD.width / 2, 156, 24, '#ffffff', 'center', 900);
  }
}

/** Title card over the live demo flight: pick a mission, learn the controls. */
export function drawTitle(ctx, best, time) {
  ctx.fillStyle = 'rgba(8,24,40,0.34)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 290, 64, 700, 470, 26);
  text(ctx, 'EMBER ISLES', FIELD.width / 2, 122, 58, PALETTE.amber, 'center', 900);
  text(ctx, 'S K Y   C O U R I E R', FIELD.width / 2, 168, 30, PALETTE.ink, 'center', 900);
  text(ctx, 'One little plane, three jobs, and a whole archipelago at golden hour.', FIELD.width / 2, 204, 18, PALETTE.muted, 'center', 600);
  MISSIONS.forEach((mission, i) => {
    const y = 252 + i * 74;
    const hoverPulse = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 2.1);
    ctx.beginPath();
    ctx.roundRect(350, y - 30, 580, 62, 15);
    ctx.fillStyle = `rgba(255,201,60,${0.10 + hoverPulse * 0.07})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,60,0.55)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, mission.name, 378, y - 9, 23, PALETTE.ink, 'left', 900);
    text(ctx, mission.brief, 378, y + 17, 15.5, PALETTE.muted, 'left', 600);
  });
  text(ctx, 'W/S or ↑/↓ pitch · A/D or ←/→ bank · SHIFT/CTRL throttle · mouse steers too', FIELD.width / 2, 492, 16.5, PALETTE.cyan, 'center', 800);
  text(ctx, `SPACE drop cargo · G gear · P pause · R restart · M mute${best ? ` · best ${best.toLocaleString('en-US')} pts` : ''}`, FIELD.width / 2, 518, 16, PALETTE.muted, 'center', 700);
  text(ctx, 'Press 1, 2 or 3 — or click a mission — to take off', FIELD.width / 2, 562, 20, PALETTE.amber, 'center', 900);
}

/** Debrief card: verdict, stars, score breakdown and the touchdown report. */
export function drawDebrief(ctx, flight, best) {
  ctx.fillStyle = flight.won ? 'rgba(8,34,26,0.38)' : 'rgba(40,14,10,0.42)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 330, 92, 620, 500, 26);
  text(ctx, flight.won ? 'SORTIE COMPLETE' : 'SORTIE OVER', FIELD.width / 2, 148, 42, flight.won ? PALETTE.green : PALETTE.red, 'center', 900);
  text(ctx, flight.verdict, FIELD.width / 2, 190, 19, PALETTE.ink, 'center', 700);
  const stars = flight.stars();
  for (let i = 0; i < 3; i += 1) {
    text(ctx, i < stars ? '★' : '☆', FIELD.width / 2 + (i - 1) * 64, 242, 54, i < stars ? PALETTE.amber : 'rgba(255,255,255,0.28)', 'center', 900);
  }
  const mins = Math.floor(flight.time / 60);
  const secs = String(Math.floor(flight.time % 60)).padStart(2, '0');
  const lines = [
    ['Mission', flight.mission.name],
    ['Objective', `${flight.done}/${flight.mission.goal}`],
    ['Flight time', `${mins}:${secs} (par ${Math.floor(flight.mission.par / 60)}:${String(flight.mission.par % 60).padStart(2, '0')})`],
    ['Time bonus', `+${flight.bonuses.timeBonus}`],
    ['Fuel + hull bonus', `+${flight.bonuses.fuelBonus + flight.bonuses.hullBonus}`],
  ];
  if (flight.touchdown) {
    const t = flight.touchdown;
    lines.push(['Touchdown', `${t.knots} kt · sink ${t.sink} fpm · gear ${t.gear ? 'down' : 'UP'}${t.onRunway ? ' · on runway' : ''}`]);
  }
  lines.forEach(([label, value], i) => {
    text(ctx, label, 420, 306 + i * 34, 18, PALETTE.muted, 'left', 700);
    text(ctx, value, 860, 306 + i * 34, 18, PALETTE.ink, 'right', 800);
  });
  const scoreY = 306 + lines.length * 34 + 16;
  text(ctx, `SCORE ${flight.score.toLocaleString('en-US')}`, FIELD.width / 2, scoreY, 36, PALETTE.amber, 'center', 900, true);
  if (best) text(ctx, `best ${best.toLocaleString('en-US')} pts`, FIELD.width / 2, scoreY + 34, 16, PALETTE.muted, 'center', 700);
  text(ctx, 'R fly it again · 1/2/3 pick a mission · ESC title', FIELD.width / 2, 562, 18, PALETTE.cyan, 'center', 800);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,24,40,0.5)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  panel(ctx, 440, 250, 400, 210, 24);
  text(ctx, 'PAUSED', FIELD.width / 2, 312, 44, PALETTE.amber, 'center', 900);
  text(ctx, 'The kettle is on. The isles wait.', FIELD.width / 2, 356, 18, PALETTE.muted, 'center', 600);
  text(ctx, 'P resume · R restart · ESC title', FIELD.width / 2, 408, 18, PALETTE.cyan, 'center', 800);
}
