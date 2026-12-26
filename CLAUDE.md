# Can you break this robot?

A website where people draw a building, then watch a robot explore it blind and
draw its own map (SLAM). The hook: people try to draw buildings that confuse it.
It will become a public GitHub repo, so code must be clean and easy to read.

## The full plan
- **Stage 1 (done):** draw a building; the robot explores and maps it.
- **Stage 2 (done):** the wheels slip, so the position guess drifts and the map bends.
- **Stage 3 (done):** the robot fixes itself. It saves "breadcrumbs" (position guess +
  laser scan), recognizes places it has been, and corrects its whole path and map
  (loop closure, pose graph optimization).
- **Stage 4 (done):** glass walls the laser can't see, a bumper, and a result card with a
  "How hard was your building?" score. Mirrors are an idea for later.
- **Stage 5:** a small backend (Hono + SQLite) for saved maps, share links,
  replays and a ranking of the hardest maps.

Build only the current stage. When a stage is done, STOP and let the user play
with it before starting the next one.

## Stage 1 requirements
1. Left panel "Real world": draw/erase walls with the mouse, place the robot, one example building.
2. Right panel "Robot's map": starts unknown, fills in. Different colors for unknown, free, wall.
3. Start, Pause, Reset, and a speed slider.
4. Simulated 360-degree laser with limited range and visible beams.
5. Explores by itself: nearest reachable edge between free and unknown; finishes when none are left.
6. Doesn't crash: A* paths, walls thickened by the robot's own size, and an
   emergency stop based on live laser readings, not the map.
7. Headless mode: one Terminal command runs the same robot code without the
   browser, at full speed, on a saved building. Prints crashes, simulated time,
   % of reachable space explored and map accuracy.

## Technical rules
- TypeScript, Vite, HTML Canvas; Node.js for headless. Web Worker only if animation gets slow.
- Write the robot logic ourselves, no robotics library.
- **The robot must never read the real walls**, only laser readings and its own
  position estimate. Only the simulator and the scoring may know the real walls.
- Keep simulator, robot brain and drawing code in separate files.
- The position estimate must be easy to replace (`PositionEstimator`).
- Fixed random seed wherever there is randomness, so every run can be repeated.
- Test the laser, map updates, path planning and emergency stop.
- Polished look: dark theme, smooth animation, good enough for a README GIF.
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
- Use the git email already on the Mac; never change it. The name is set for this repo only.
- Never commit passwords, keys or junk files.
- Do NOT create a GitHub repo, push or publish anything until the user asks.

## Working with the user
- They are a beginner: plain English, simple explanations with an everyday comparison.
- Small steps. After each: run it, check it, then say what was built, which file, what to try.
- Show a short plan and wait for an OK before each new stage.
- Keep this file up to date so a new session can continue.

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
- Wheel slip lives in `src/sim/wheelSensors.ts`. The robot moves correctly but its
  wheels report slightly wrong numbers, so `WheelEstimator` drifts. Default 0.5%.
- Grids can have a border (`borderColumns/Rows`): the robot's map is larger than the
  plot, because a lost robot may believe it is outside. Always convert between metres
  and cells with the helpers in `src/shared/grid.ts`.
- Self-correction (Stage 3) is `SelfCorrectingEstimator` (`src/robot/selfCorrectingEstimator.ts`):
  breadcrumbs, `scanOutline.ts` + `scanMatcher.ts` (compare two scans), `poseGraph.ts`
  (relax the path). `robot.ts` draws a new map whenever `corrections` goes up, 40
  breadcrumbs per tick, while the robot stands still. Without it: `WheelEstimator`.
- Map accuracy (`src/sim/scoring.ts`) is an F1 score of "found walls" and "true walls" with a
  10 cm tolerance (one cell, not diagonal). Only walls that the laser can see from where the robot
  can stand count (`visibleWalls.ts`). Unexplored areas only lower "Explored", so the page doesn't
  punish a map twice or start at 0%. Numbers from before this change are not comparable.
- Glass (Stage 4) is `G` in building files. The laser passes through it, the body doesn't. The simulator
  reports a touch as `SensorReadings.bump`: only a direction, never what it was. Touching glass is a
  bump, touching a wall is a crash.
- `src/robot/touchMemory.ts` remembers touches relative to breadcrumbs, so the marks move along when the
  map is corrected. The map keeps glass in its own layer, because passing beams would vote it away.
- Undiscovered glass doesn't lower map accuracy; glass drawn in the right place counts as a true wall.
- `src/sim/hiddenWalls.ts`: glass may not hide walls that the robot could otherwise map (it was locked in by glass
  and still got "100% explored, Hard"). It compares visible walls with and without glass. Fair buildings
  have 0-5 hidden cells, sealed ones 12 or more, so the limit is 10. The page refuses to start and marks
  them red, headless mode only prints a note. Stage 5 must use the same check for the ranking.
- `src/sim/difficulty.ts` gives 0-100 points: missed floor 30, map mistakes 30, slowed down 25, bumps 15.
  A crash or an unfinished run gives 100. `src/ui/resultCard.ts` shows it.
- Plot 16 x 12 m, cells 10 cm, robot radius 20 cm, laser range 4 m.

## Lessons from testing (don't undo these)
- Beams that clip a corner must not vote for a wall: guessing made "phantom walls"
  that blocked doors and kept the robot driving back and forth forever.
- The emergency stop must also cover braking while turning. Checking only straight
  ahead caused crashes.
- The planner needs 2 cm of spare room, the reflex 1 cm. Laser noise is about 1 cm:
  a smaller reflex margin crashes, a smaller planner margin makes the robot freeze.
  So it refuses gaps with less than 2 cm to spare per side (scoring still counts them).
- Shortcuts across the path must measure the real distance to walls, not just check cells.
- In tight diagonal gaps the robot may stand up to 4 cm off a cell's middle
  (`spotIn` in driveSpace.ts). Checking only the middle made it refuse wide enough gaps.
- Drifting maps (Stage 2): a seen cell must never become unknown again, or the robot
  explores forever. Wall cells remember their exact offset, and one hit outweighs 3
  passing beams, or doors look too narrow and thin pillars vanish from the map.
- The corrected map is precise to 1 or 2 cm, so gaps of about 50 cm can look closed.
  Accepted: that is part of the game.
- Walls have two sides (Stage 3). Without comparing which way walls face, the robot
  matched the front of a wall with its back, and maps shifted by exactly 20 cm.
- Search only as far as the robot is unsure about that one place (`uncertaintiesFrom`).
  Refuse matches that are ambiguous, overlap too little, or contradict the path.
  When links contradict, drop only the worst one and look again.
- Corridors say nothing about how far along the robot is (`forgetWeakDirection`).
- After a small correction, keep what the old map knew, walls too (`fillGapsFrom`).
  Otherwise every redraw creates new edges and the robot drives on for minutes.
- Tried without success: an extra breadcrumb at every goal (slower), redrawing the map
  before giving up (no gain), 60 instead of 45 agreeing beams (gets lost in big halls).
- Always driving to the nearest unseen spot looks broken: the robot keeps turning back for
  specks behind it. `TURN_AROUND_COST` (robot.ts) makes that unattractive. 20 cells was
  best of 0-45: 30 is a little faster but explored less in two random buildings.
- Check lap (`planCheckLap` in robot.ts): when everything is explored but the robot's own doubt is
  above 7 cm, it drives back to a breadcrumb it is sure about. At most 2 laps. It must stay near walls
  (`landmarks.ts`): crossing the middle of a big hall made it more lost. Tried without success:
  ignoring new edges during the lap until a correction happens.
- Not all lost accuracy is drift. Scans between breadcrumbs are drawn before the position is
  corrected, which smudges walls: 3-5 points at 3% slip. Not fixed yet.
- Tune on one set of seeds, check on others: the lap gained 2.4 points on the first, 0.6 and 1.1 on new ones.
- A bump must cancel the escape path too: with a stale one the robot bumped the same glass 276 times.
- Back away from the side that was touched. Always reversing pressed it into glass behind it forever.
  In a glass corner that isn't enough: it rocked between both panes and gave up in an open hall. So from
  the third bump in one place it turns away from everything it touched there and drives out.
  After 12 bumps within 15 cm it is trapped and finishes.
- Mark only 10 cm of glass to each side of a touch (`PATCH_REACH`). 15 cm closed 60 cm doors.
- Slipping wheels report a tiny backward speed while turning on the spot. The emergency stop must not
  take that for reversing (`REVERSING_SPEED`).
- After changing the robot for glass, compare buildings without glass: they should behave identically.
- One failed plan doesn't mean finished. Wait a moment and try again.
- `buildings/hard/` holds buildings that once broke the robot. `npm test` runs them all.
- New project agents only load when a session starts.

## Progress
Stage 1:
- [x] 1. Project setup
- [x] 2. Real world: draw, erase, place robot, example building
- [x] 3. Laser + tests
- [x] 4. Robot's map + tests
- [x] 5. A* path planning + tests
- [x] 6. Self-driving, emergency stop, controls + tests
- [x] 7. Headless mode
- [x] 8. robot-tester: three rounds done, everything found is fixed
- [x] 9. Polish and README (GIF still to be recorded)

Stage 2:
- [x] 1. Border around the robot's map
- [x] 2. Slipping wheels + tests
- [x] 3. Ghost, slip slider, position error, real-walls overlay
- [x] 4. `--slip` in headless mode
- [x] 5. robot-tester: 353 runs, 0 crashes, 0 unfinished, longest standstill 5.8 s

Stage 3:
- [x] 1. Scan matching and pose graph + tests
- [x] 2. Breadcrumbs, recognizing places, correcting the path
- [x] 3. Redrawing the map
- [x] 4. Page: breadcrumbs, green lines, Self-correction switch, `--no-correction`
- [x] 5. robot-tester: two rounds. The last two fixes were checked in the main session.
- [x] 6. Turning around costs extra, so the robot finishes what is ahead first.
  50 random buildings: time 136 -> 122 s, full stops 31 -> 20, explored 99.3 -> 99.99%.

- [x] 7. Fairer map accuracy. 50 random buildings, 0.5% slip, median: with self-correction
  99.6 (old score) -> 99.9%, without it 89.8 -> 29.2%.
- [x] 8. Check lap before finishing. 50 random buildings, average accuracy without -> with:
  0.5% slip 99.3 -> 99.3%, 1.5% 96.3 -> 98.7%, 3% 89.2 -> 92.1%, for 3-7% more time.
  robot-tester: two rounds, 0 crashes, every run finished.

Stage 4:
- [x] 1. Glass in the editor, in building files and in the simulator + tests
- [x] 2. Bumper: feel, back off, find another way + tests
- [x] 3. Remembering glass on the map + tests
- [x] 4. Result card and difficulty score + tests
- [x] 5. robot-tester: three rounds, the last one found nothing serious. A robot that is really trapped
  takes about 11 s to give up (accepted).

**Stage 4 is done. Waiting for the user to play with it and approve Stage 5.**

Stage 4 scores, 100 random buildings with a third of the walls as glass, 2% slip: 0 crashes, all finished,
explored 99.2%, accuracy 95.5% on average (median 96.6%), about 10 bumps. `buildings/glass/` at 0.5% slip,
seeds 1-3: explored 100%, accuracy 99.9%. Buildings without glass: exactly the same runs as in Stage 3 (67 of 67).

Scores at the default slip of 0.5%, before (Stage 2) and after (Stage 3):
- 50 random buildings: median position error 1.83 m -> 0.02 m, worst 3.99 -> 0.26 m, 0 crashes.
- Maze: explored 36-84% -> 100%, accuracy (old score) 96% on average (seeds 1 and 7, after step 6).
- Example building, seed 1: error 1.98 -> 0.03 m, explored 93% -> 100%, accuracy (old score) 79% -> 99%.

Known weak spots: halls wider than the 4 m laser range (error around 1 m at 2% slip,
nothing to match, and once it is more than 1 m lost a check lap can make it worse), and tight gaps, which can look closed or take up to 10 s to get through.
Glass adds two more: at 2% slip about 2 in 100 random maps come out badly bent, and long panes in big halls
bend the map even at 0.5% slip (average accuracy around 65% in the worst test building). There the shorter glass marks may
have cost some accuracy (76% before, 18 seeds, not certain). The empty default plot scores "Hard" for the same reason.
