# Can you break this robot?

A website where people draw a building, then watch a robot explore it blind and
draw its own map (SLAM). The hook: people try to draw buildings that confuse it.
The GitHub repo is public, so code must be clean and easy to read.

**Before changing `src/robot/` or `src/sim/`, read `docs/robot-notes.md`.** It explains the details and lists
what testing taught us. Many odd-looking numbers there fix a real bug.

## Plan and progress
- **Stages 1-4 (done):** exploring and mapping, slipping wheels, self-correction (loop closure, pose graph),
  glass walls with a bumper and a difficulty score. Still open: a GIF for the README.
- **Stage 5 (next, waiting for the user's OK):** a small backend (Hono + SQLite) for saved maps, share links,
  replays and a ranking of the hardest maps.
- Idea for later: mirrors.

Build only the current stage. When a stage is done, STOP and let the user play
with it before starting the next one.

## Technical rules
- TypeScript, Vite, HTML Canvas; Node.js for headless. Web Worker only if animation gets slow.
- Write the robot logic ourselves, no robotics library.
- **The robot must never read the real walls**, only laser readings and its own
  position estimate. Only the simulator and the scoring may know the real walls.
- Keep simulator, robot brain and drawing code in separate files.
- The position estimate must be easy to replace (`PositionEstimator`).
- Fixed random seed wherever there is randomness, so every run can be repeated.
- Test the laser, map updates, path planning and emergency stop.
- The emergency stop uses live laser readings, never the map.
- Polished look: smooth animation, good enough for a README GIF.
- Page style: one flat control console. Thin lines, monospace font, square corners. No cards, shadows or gradients.
  The accent green only marks what is active or important (tool, Start, map accuracy).
- Two themes, dark (default) and bright. Every new color needs both: page colors in `style.css`, canvas colors in
  `theme.ts`. Read `COLORS` while drawing, never store it, because it changes with the switch.

## Agent rules
- Build everything in the main session, one step at a time. Never several agents editing code.
- Other subagents only for research or reviewing a finished stage. Tell the user which and why.
- `robot-tester` (project subagent, read-only) runs the test buildings and reports
  what failed, where, how to repeat it and the likely cause.
- After each big change to the robot: run robot-tester, fix, run it again, and
  show the user the scores before and after.

## Git rules
- Commit after each working step with a clear message.
- The git name and email are set for this repo only. The email is a GitHub noreply address on purpose, to keep the
  real one private: never change it.
- Never commit passwords, keys or junk files.
- The GitHub repo is `slam-robot-playground`, public. Do NOT push or publish anything until the user asks.

## Working with the user
- They are a beginner: plain English, simple explanations with an everyday comparison.
- Small steps. After each: run it, check it, then say what was built, which file, what to try.
- Show a short plan and wait for an OK before each new stage.
- Keep this file up to date so a new session can continue, but short: details, lessons and scores belong in
  `docs/robot-notes.md`.

## Commands
- `npm run dev` website, `npm test` tests (about 40 s), `npm run build` type check + build
- `npm run headless -- buildings/test/*.json buildings/glass/*.json [--seed 2] [--slip 0] [--no-correction] [--map] [--max-time 600]`

## How the code fits together
- `src/shared/robotInterface.ts` is the only link between robot and world: sensor
  readings in, drive command out. 20 ticks per simulated second.
- `src/sim/mission.ts` joins simulator + robot. The website (`src/ui/missionPlayer.ts`)
  and headless mode (`src/headless/run.ts`) both run it, so results are the same.
- `src/robot/robot.ts` is the brain's main loop. `tests/robotIndependence.test.ts`
  fails if anything in `src/robot/` imports the simulator.
- Grids can have a border (`borderColumns/Rows`): the robot's map is larger than the
  plot, because a lost robot may believe it is outside. Always convert between metres
  and cells with the helpers in `src/shared/grid.ts`.
- Plot 16 x 12 m, cells 10 cm, robot radius 20 cm, laser range 4 m.

## Testing tips
- Tune on one set of seeds, check on others: the lap gained 2.4 points on the first, 0.6 and 1.1 on new ones.
- After changing the robot for glass, compare buildings without glass: they should behave identically.
- `buildings/hard/` holds buildings that once broke the robot. `npm test` runs them all.
- New project agents only load when a session starts.
