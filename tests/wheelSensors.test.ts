import { describe, expect, it } from "vitest";
import { applyMotion, distanceBetween, type Pose } from "../src/shared/geometry.ts";
import { createRandom } from "../src/shared/random.ts";
import { WheelSensors } from "../src/sim/wheelSensors.ts";

const STEP = { distance: 0.04, turn: 0 };

/** Drives straight ahead and returns how far off the believed position is at the end. */
function errorAfter(metres: number, slip: number, seed: number): number {
  const sensors = new WheelSensors(slip, createRandom(seed));
  let real: Pose = { x: 0, y: 0, heading: 0 };
  let believed = real;
  for (let driven = 0; driven < metres; driven += STEP.distance) {
    real = applyMotion(real, STEP);
    believed = applyMotion(believed, sensors.read(STEP));
  }
  return distanceBetween(real, believed);
}

function averageError(metres: number, slip: number): number {
  const seeds = Array.from({ length: 50 }, (_, seed) => seed);
  return seeds.reduce((sum, seed) => sum + errorAfter(metres, slip, seed), 0) / seeds.length;
}

describe("wheel sensors", () => {
  it("are exact without slip", () => {
    const { distance, turn } = new WheelSensors(0, createRandom(1)).read({ distance: 0.04, turn: 0.1 });
    expect(distance).toBeCloseTo(0.04, 12);
    expect(turn).toBeCloseTo(0.1, 12);
  });

  it("report nothing while the robot stands still", () => {
    const { distance, turn } = new WheelSensors(0.05, createRandom(1)).read({ distance: 0, turn: 0 });
    expect(Math.abs(distance)).toBe(0);
    expect(Math.abs(turn)).toBe(0);
  });

  it("get worse with distance and with more slip", () => {
    expect(averageError(20, 0.01)).toBeGreaterThan(2 * averageError(5, 0.01));
    expect(averageError(10, 0.02)).toBeGreaterThan(1.5 * averageError(10, 0.01));
  });

  it("make the same mistakes for the same seed", () => {
    expect(errorAfter(10, 0.01, 3)).toBe(errorAfter(10, 0.01, 3));
    expect(errorAfter(10, 0.01, 3)).not.toBe(errorAfter(10, 0.01, 4));
  });
});
