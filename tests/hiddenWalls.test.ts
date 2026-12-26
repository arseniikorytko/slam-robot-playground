import { describe, expect, it } from "vitest";
import { FLOOR, GLASS } from "../src/sim/building.ts";
import { findWallsHiddenByGlass } from "../src/sim/hiddenWalls.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

/** A square glass ring around the robot at (8, 6). `size` is its inner width in cells. */
function glassRing(size: number) {
  const building = emptyBuilding();
  const left = 80 - size / 2;
  const top = 60 - size / 2;
  addWall(building, left - 2, top - 2, size + 4, size + 4, GLASS);
  addWall(building, left, top, size, size, FLOOR);
  return building;
}

const hiddenIn = (building: ReturnType<typeof emptyBuilding>) => findWallsHiddenByGlass(building, building.robotStart).length;

describe("walls hidden by glass", () => {
  it("finds the outer walls when the robot is locked in by glass", () => {
    expect(hiddenIn(glassRing(20))).toBeGreaterThan(300);
  });

  it("accepts the same glass with a 60 cm door", () => {
    const building = glassRing(20);
    addWall(building, 88, 57, 6, 6, FLOOR);
    expect(hiddenIn(building)).toBe(0);
  });

  it("doesn't accept a door that is too narrow for the robot", () => {
    const building = glassRing(20);
    addWall(building, 88, 58, 6, 3, FLOOR);
    expect(hiddenIn(building)).toBeGreaterThan(300);
  });

  it("accepts sealed glass when the laser can still see every wall", () => {
    const building = glassRing(20);
    addWall(building, 60, 40, 40, 2);
    addWall(building, 60, 78, 40, 2);
    addWall(building, 60, 40, 2, 40);
    addWall(building, 98, 40, 2, 40);
    expect(hiddenIn(building)).toBe(0);
  });

  it("accepts a glass box that the robot can drive around", () => {
    const building = emptyBuilding();
    addWall(building, 100, 50, 20, 20, GLASS);
    expect(hiddenIn(building)).toBe(0);
  });

  it("ignores places that are closed off by normal walls", () => {
    const building = emptyBuilding();
    addWall(building, 60, 40, 40, 2);
    addWall(building, 60, 78, 40, 2);
    addWall(building, 60, 40, 2, 40);
    addWall(building, 98, 40, 2, 40);
    expect(hiddenIn(building)).toBe(0);
  });
});
