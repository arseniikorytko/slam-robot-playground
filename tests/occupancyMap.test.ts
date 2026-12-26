import { describe, expect, it } from "vitest";
import { OccupancyMap } from "../src/robot/occupancyMap.ts";
import type { LaserBeam } from "../src/shared/laserScan.ts";
import { cellIndex } from "../src/shared/grid.ts";
import { createRandom } from "../src/shared/random.ts";
import { PLOT } from "../src/sim/building.ts";
import { scanWithLaser } from "../src/sim/laser.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const POSE = { x: 8.05, y: 6.05, heading: 0 }; // the centre of cell (80, 60)

/** Shows the map the same single beam several times. */
function mapAfter(beam: LaserBeam, scans: number): OccupancyMap {
  const map = new OccupancyMap(PLOT);
  for (let i = 0; i < scans; i++) map.addScan(POSE, { maxRange: 4, beams: [beam] });
  return map;
}

const stateAt = (map: OccupancyMap, column: number, row = 60) => map.stateOf(cellIndex(PLOT, column, row));

describe("occupancy map", () => {
  it("starts completely unknown", () => {
    const map = new OccupancyMap(PLOT);
    expect(stateAt(map, 80)).toBe("unknown");
  });

  it("marks free space up to the hit, a wall at the hit, and nothing behind it", () => {
    const map = mapAfter({ angle: 0, distance: 1.95, hit: true }, 3); // wall begins at x = 10
    expect(stateAt(map, 90)).toBe("free");
    expect(stateAt(map, 99)).toBe("free");
    expect(stateAt(map, 100)).toBe("wall");
    expect(stateAt(map, 101)).toBe("unknown");
  });

  it("does not invent a wall when a beam hits nothing", () => {
    const map = mapAfter({ angle: 0, distance: 4, hit: false }, 3);
    expect(stateAt(map, 119)).toBe("free");
    expect(stateAt(map, 120)).toBe("free");
    expect(stateAt(map, 121)).toBe("unknown");
  });

  it("changes its mind when the world changes", () => {
    const map = mapAfter({ angle: 0, distance: 1.95, hit: true }, 50);
    for (let i = 0; i < 20; i++) {
      map.addScan(POSE, { maxRange: 4, beams: [{ angle: 0, distance: 4, hit: false }] });
    }
    expect(stateAt(map, 100)).toBe("free");
  });

  it("does not invent walls behind a corner that beams only just clip", () => {
    const building = emptyBuilding();
    addWall(building, 90, 50, 1, 1); // a single pillar, seen from many places
    const map = new OccupancyMap(PLOT);
    const random = createRandom(1);
    for (let i = 0; i < 400; i++) {
      const pose = { x: 7.5 + (i % 20) * 0.053, y: 4.03 + Math.floor(i / 20) * 0.031, heading: i };
      map.addScan(pose, scanWithLaser(building, pose, random));
      const phantoms = [...building.walls.keys()].filter((c) => map.stateOf(c) === "wall" && !building.walls[c]);
      expect(phantoms).toEqual([]);
    }
  });

  it("matches the real building when given noisy scans", () => {
    const building = emptyBuilding();
    addWall(building, 60, 40, 40, 2);
    addWall(building, 100, 40, 2, 40);
    const map = new OccupancyMap(PLOT);
    const random = createRandom(1);
    for (let i = 0; i < 20; i++) map.addScan(POSE, scanWithLaser(building, POSE, random));

    let known = 0;
    let wrong = 0;
    building.walls.forEach((wall, index) => {
      const state = map.stateOf(index);
      if (state === "unknown") return;
      known++;
      if ((state === "wall") !== (wall === 1)) wrong++;
    });
    expect(known).toBeGreaterThan(2000);
    expect(wrong / known).toBeLessThan(0.005);
  });
});
