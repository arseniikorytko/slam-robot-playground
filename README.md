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

When it can't reach any more frontiers, it is done.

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

In this version the robot always knows its exact position. It is told where it
starts and how big the plot is, and its wheels never slip. That will change.

## Run it without a browser

The same robot code, at full speed. Buildings you save on the website work here too.

```bash
npm run headless -- buildings/example.json
```

It prints crashes, simulated time, how much of the reachable space was explored and
how accurate the map is. Add `--map` to see the map as text. Randomness uses a fixed
seed, so every run can be repeated exactly; change it with `--seed 2`.

## Tests

```bash
npm test
```

## Roadmap

- [x] **Stage 1:** explore and map any building
- [ ] **Stage 2:** the wheels slip, so the robot gets lost and the map bends
- [ ] **Stage 3:** the robot recognizes places it has been and corrects its map (loop closure)
- [ ] **Stage 4:** scores, and tricks such as glass walls
- [ ] **Stage 5:** shared buildings, replays and a ranking of the hardest maps
