import { describe, expect, it } from "vitest";
import { createRandom } from "../src/shared/random.ts";
import { LASER, scanWithLaser } from "../src/sim/laser.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const PERFECT = { ...LASER, noise: 0 };
const EAST = 0;
const SOUTH = 90;
const WEST = 180;

describe("laser", () => {
  it("measures the exact distance to a wall", () => {
    const building = emptyBuilding();
    addWall(building, 100, 40, 2, 40); // starts at x = 10 m, two metres east of the robot

    const { beams } = scanWithLaser(building, building.robotStart, createRandom(1), PERFECT);

    expect(beams[EAST].hit).toBe(true);
    expect(beams[EAST].distance).toBeCloseTo(2);
    expect(beams[30].distance).toBeCloseTo(2 / Math.cos(Math.PI / 6));
  });

  it("does not see beyond its range", () => {
    const building = emptyBuilding();
    const { beams } = scanWithLaser(building, building.robotStart, createRandom(1), PERFECT);
    expect(beams.every((beam) => !beam.hit && beam.distance === LASER.maxRange)).toBe(true);
  });

  it("does not see through walls", () => {
    const building = emptyBuilding();
    addWall(building, 60, 40, 1, 40); // near wall, right edge at x = 6.1 m
    addWall(building, 50, 40, 1, 40); // hidden behind it
    const { beams } = scanWithLaser(building, building.robotStart, createRandom(1), PERFECT);
    expect(beams[WEST].distance).toBeCloseTo(1.9);
  });

  it("measures angles from where the robot faces", () => {
    const building = emptyBuilding();
    addWall(building, 40, 80, 80, 2); // y = 8 m, south of the robot
    const facingSouth = { ...building.robotStart, heading: Math.PI / 2 };

    const { beams } = scanWithLaser(building, facingSouth, createRandom(1), PERFECT);

    expect(beams[0].distance).toBeCloseTo(2);
    expect(beams[SOUTH].hit).toBe(false);
  });

  it("gives the same noisy scan for the same seed", () => {
    const building = emptyBuilding();
    addWall(building, 100, 40, 2, 40);
    const scan = (seed: number) => scanWithLaser(building, building.robotStart, createRandom(seed));

    expect(scan(7)).toEqual(scan(7));
    expect(scan(7)).not.toEqual(scan(8));
    expect(Math.abs(scan(7).beams[EAST].distance - 2)).toBeLessThan(0.05);
  });
});
