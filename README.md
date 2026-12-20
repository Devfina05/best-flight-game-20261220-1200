# best-flight-game-20261220-1200

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Devfina05/best-flight-game-20261220-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Devfina05/best-flight-game-20261220-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Ember Isles Sky Courier** — a complete flight game in the browser. One little
red courier plane, a golden-hour archipelago of eleven islands, and three jobs:
thread eight sky-rings over the isles, drop parachute cargo crates onto glowing
island pads, and bring her home to the lit runway at Ember Home. Real flight
feel — throttle, banked turns, stall, fuel, hull, crosswind gusts and cloud
turbulence — with a lit instrument panel (attitude, airspeed, altimeter),
altitude / speed / heading HUD, compass tape, minimap, objective marker,
synthesised engine and wind audio, and a star-rated debrief after every sortie.

Tip: ease the throttle back before the final approach — the lit runway at
Ember Home rewards a slow, flat arrival over a fast, bouncy one.

## Controls

- **W/S or ↑/↓** pitch · **A/D or ←/→** bank · **SHIFT/CTRL** throttle
- **Mouse drag** steers like a yoke · **SPACE** drop cargo · **G** landing gear
- **1/2/3** pick a mission · **P** pause · **R** restart · **M** mute · **ESC** title

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files under `game/` with no build step and no network
requests; any static HTTP server works. `node main.ts` (with
`MAKEFUN_OUTPUT_DIR` set outside the grader) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`.

Source layout: `game/src/config.js` (tuning, missions, palette),
`world.js` (islands, terrain, runway, rings, pads), `flight.js` (flight model
and mission rules), `render.js` (perspective chase camera and scenery),
`hud.js` (instruments, minimap, screens), `input.js`, `audio.js`,
`shots.js` (screenshot scenes), `main.js` (loop and screen state).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
