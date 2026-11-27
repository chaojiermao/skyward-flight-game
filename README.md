# skyward-flight-game

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/chaojiermao/skyward-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/chaojiermao/skyward-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Skyward Courier** — an original chase-view flight game in plain HTML5 canvas and
JavaScript, with no build step and no network requests. You fly a little red-and-cream
mail plane down a long valley: take off from the home strip, thread the golden rings,
gather floating fuel stars without wasting the tank, dodge birds and thunderheads,
and put the plane down gently on the far runway to deliver the mail.

Three sorties, three times of day:

- **Dawn Ring Run** — six rings down the valley at first light.
- **Coastal Post Run** — a midday river run on a shorter tank.
- **Storm Pass Delivery** — a dusk run through a narrow pass with storm cells on the course.

The cockpit is fully instrumented: airspeed, altitude, a heading compass, an
artificial horizon, and throttle / fuel / hull bars. The flight model rewards
discipline — bank to turn, trade speed for climb, respect the stall, and arrive over
the far strip slow and gentle or not at all.

## Run it

Serve the `game/` folder with any static file server and open it in a desktop browser:

```sh
node serve.ts          # from this repository's root, then open the /game/ address it prints
# or: python3 -m http.server --directory game 8080
```

Hand-in program (what the grader runs; writes `game/`, `screenshots/` and
`dossier.json` to the output directory):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

| Control | Keys |
| --- | --- |
| Steer (pitch / roll) | Arrow keys or WASD — or move the mouse, or drag on a touch screen |
| Throttle up / down | Shift / Ctrl, E / Q, or the mouse wheel |
| Pause | P |
| Restart the sortie | R |
| Confirm / start | Enter |

Take off past 52 kt with a gentle pull; land under 48 kt with a sink rate the gear
can forgive. Rings score 300, stars score 100 and refill the tank, and a smooth
delivery pays a landing bonus. High scores per sortie are kept in the browser.

## Layout

- `game/` — the game itself: `index.html` plus ES modules under `game/src/`
  (`config`, `input`, `audio`, `world`, `missions`, `flight`, `particles`,
  `render`, `hud`, `main`), each with one clear job.
- `screenshots/` — the maker's screenshots of the game, listed in `shots.json`.
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` — the make.fun dossier library.
- `serve.ts` — a tiny local static server for playing while developing.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
