# Can you break this robot?

Draw a building, then watch a robot explore it blind. It has never seen your
building. All it has is a laser and its wheels, and from those it draws its own map.

Your job: draw a building that confuses it.

## Try it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
npm run dev
```

Open the address it prints. Press **Start** to explore the example, or press
**Clear** and draw your own building. You can even add and remove walls while the
robot is driving.

## How the robot thinks

Twenty times per simulated second, the robot repeats this loop:

1. **Sense.** The laser measures the distance to the walls in 360 directions, up to 4 metres away.
2. **Map.** Cells that a beam crossed get a vote for "free". The cell where it stopped gets a vote for "wall".
3. **Choose.** It looks for the nearest *frontier*: an edge between free and unknown space.
4. **Plan.** A\* finds a good path there, keeping the robot's body away from the walls.
5. **Drive.** It follows the path. If the live laser sees something too close, it brakes, whatever the map says.

When it can't reach any more frontiers, it is done (or it checks its map first, see below).

## No cheating

The robot never sees the real walls. The code is split to make that easy to check:

| Folder | What it does | Knows the real walls? |
| --- | --- | --- |
| `src/robot/` | The robot's brain: map, planning, driving, emergency stop | **No** |
| `src/sim/` | The real world: building, laser, movement, crashes, scoring | Yes |
| `src/shared/` | Geometry and the messages between robot and world | No |
| `src/ui/` | The website | Only to draw the left panel |
| `src/headless/` | Runs the robot in the terminal | Only through the simulator |

A test fails if any file in `src/robot/` imports the simulator.

The robot is only told where it starts and how big the plot is.

## Why the map bends

The robot has no GPS. It works out where it is by counting how far its wheels turned,
like walking blindfolded and counting your steps. But wheels slip a little, and every
small mistake stays in the count forever. After a minute of driving, the robot can be
metres away from where it thinks it is, and it draws every new wall in the wrong place.

- The dashed **ghost** in the left panel shows where the robot *thinks* it is.
- **Show the real walls** puts the real building on top of the robot's map.
- **Wheel slip** makes it better or worse. Use the slider or type a number from 0 to 10; 0 gives a perfect map.

## How the robot fixes its map

1. **Breadcrumbs.** Every half metre it saves where it thinks it is and what its laser sees.
2. **Comparing scans.** It lays each scan over the previous one, like two pieces of
   tracing paper, to measure how far it really moved.
3. **Recognizing places.** When it comes back to an old place, it compares scans again.
   Unclear matches are refused, because one wrong match can ruin the whole map.
4. **Straightening the path.** Imagine rubber bands between the breadcrumbs. A recognized
   place adds a new band, and all breadcrumbs move until the bands are relaxed.
   Then the robot draws its map again.
5. **Checking its map.** When everything is explored but the robot is unsure where it is,
   it drives back to a place it knows well. It can't see its real error, but it knows
   that a little doubt adds up with every step. If it's still sure enough, it skips this.

This is called graph SLAM: scan matching, loop closure and pose graph optimization.
Switch off **Self-correction** on the page to see what happens without it.

It still has weak spots. In a hall wider than its 4 m laser range there is nothing to
compare, so it can drift. And a gap with only 2 cm to spare on each side may look closed.

## Glass

The laser goes straight through glass, so the robot sees a free way where there is none.
It only finds out by touching it, like you would in the dark:

1. Its **bumper** tells it that something is there, and on which side. Not what it is.
2. It backs off and marks a short piece of glass on its map. The laser keeps saying
   "nothing here", so these marks are kept apart from what the laser sees.
3. It plans a new way. Two touches close together on the same line are joined into one pane.

A touch at a glass wall is counted as a bump, not as a crash.

Sealed glass can keep the robot so far away from some walls that its laser never reaches them.
That would be unfair, so the page marks those walls red and asks for a door before the robot starts.

## Staying safe

Even when it is lost, the robot shouldn't crash: its emergency stop trusts only the live laser.

## How the map is scored

- **Explored:** how much of the floor that the robot can reach is on its map.
- **Map accuracy:** do the walls match? A drawn wall may be up to 10 cm off. It combines
  two questions into one number (the F1 score), so drawing too few or too many walls both cost points:
  - *Found walls:* how many of the real walls did the robot draw?
  - *True walls:* how many of the walls it drew are real?

Glass that it bumped into counts as a real wall. Glass that it never found costs nothing.
Only walls that the laser can see from somewhere the robot can go count, so not the insides
of thick walls. Areas it hasn't explored yet lower "Explored", not the accuracy.

### How hard was your building?

When the robot is done, your building gets up to 100 points: 30 for floor it missed, 30 for
mistakes on its map, 25 for slowing it down (compared to the size of the floor) and 15 for
bumping into glass. If the robot crashes or never finishes, you get all 100.

## Run it without a browser

The same robot code, at full speed. Buildings you save on the website work here too.

```bash
npm run headless -- buildings/example.json
```

It prints crashes, simulated time, how much of the reachable space was explored and
how accurate the map is. Add `--map` to see the map as text. Randomness uses a fixed
seed, so every run can be repeated exactly; change it with `--seed 2`. Set the wheel
slip in percent with `--slip 1`, or use `--slip 0` for perfect wheels.
With `--no-correction` the robot only counts its wheel turns, so its map bends.

## Tests

```bash
npm test
```

## Roadmap

- [x] **Stage 1:** explore and map any building
- [x] **Stage 2:** the wheels slip, so the robot gets lost and the map bends
- [x] **Stage 3:** the robot recognizes places it has been and corrects its map (loop closure)
- [x] **Stage 4:** glass walls that the laser can't see, and a difficulty score
- [ ] **Stage 5:** shared buildings, replays and a ranking of the hardest maps
