# Robot notes

How the robot and its scoring work in detail, and what testing taught us.
Read this before changing anything in `src/robot/` or `src/sim/`.

## Details
- Wheel slip lives in `src/sim/wheelSensors.ts`. The robot moves correctly but its
  wheels report slightly wrong numbers, so `WheelEstimator` drifts. Default 0.5%.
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
- A bump must cancel the escape path too: with a stale one the robot bumped the same glass 276 times.
- Back away from the side that was touched. Always reversing pressed it into glass behind it forever.
  In a glass corner that isn't enough: it rocked between both panes and gave up in an open hall. So from
  the third bump in one place it turns away from everything it touched there and drives out.
  After 12 bumps within 15 cm it is trapped and finishes.
- Mark only 10 cm of glass to each side of a touch (`PATCH_REACH`). 15 cm closed 60 cm doors.
- Slipping wheels report a tiny backward speed while turning on the spot. The emergency stop must not
  take that for reversing (`REVERSING_SPEED`).
- One failed plan doesn't mean finished. Wait a moment and try again.

## Scores and known weak spots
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

- Score history. 50 random buildings each. Turning-around cost: time 136 -> 122 s, explored 99.3 -> 99.99%.
  Check lap, average accuracy without -> with: 0.5% slip 99.3 -> 99.3%, 1.5% 96.3 -> 98.7%, 3% 89.2 -> 92.1%,
  for 3-7% more time.
- A robot that is really trapped by glass takes about 11 s to give up (accepted).
