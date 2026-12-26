import { describe, expect, it } from "vitest";
import { rateDifficulty, type MissionResult } from "../src/sim/difficulty.ts";

/** A quick, perfect run. */
const PERFECT: MissionResult = {
  isFinished: true,
  explored: 1,
  floorArea: 100,
  foundWalls: 1,
  trueWalls: 1,
  accuracy: 1,
  time: 30,
  crashes: 0,
  bumps: 0,
};
const rate = (changes: Partial<MissionResult>) => rateDifficulty({ ...PERFECT, ...changes });

describe("difficulty", () => {
  it("is zero for a quick, perfect run", () => {
    expect(rate({})).toMatchObject({ points: 0, level: "Easy" });
  });

  it.each([{ explored: 0.8 }, { accuracy: 0.9 }, { time: 200 }, { bumps: 10 }])("goes up with %o", (change) => {
    expect(rate(change).points).toBeGreaterThan(0);
  });

  it("never passes the maximum, and the parts add up to the total", () => {
    const { points, parts, level } = rate({ explored: 0, accuracy: 0, time: 9999, bumps: 999 });
    expect(points).toBe(100);
    expect(parts.reduce((sum, part) => sum + part.max, 0)).toBe(100);
    expect(level).toBe("Robot breaker");
  });

  it("compares time to the size of the floor", () => {
    expect(rate({ time: 200, floorArea: 200 }).points).toBeLessThan(rate({ time: 200, floorArea: 50 }).points);
  });

  it("doesn't call a tiny empty room difficult", () => {
    expect(rate({ time: 2.3, floorArea: 1 }).level).toBe("Easy");
  });

  it("gives everything when the robot crashes or never finishes", () => {
    expect(rate({ crashes: 1 }).points).toBe(100);
    expect(rate({ isFinished: false }).points).toBe(100);
  });
});
