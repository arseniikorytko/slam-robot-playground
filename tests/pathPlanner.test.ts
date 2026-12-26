import { describe, expect, it } from "vitest";
import { DriveSpace } from "../src/robot/driveSpace.ts";
import { OccupancyMap } from "../src/robot/occupancyMap.ts";
import { findCheapest, findPath } from "../src/robot/pathPlanner.ts";
import { PriorityQueue } from "../src/robot/priorityQueue.ts";
import { cellCenter, cellFromIndex, cellIndex } from "../src/shared/grid.ts";
import { ROBOT_RADIUS } from "../src/shared/robotBody.ts";
import { PLOT, touchesWall, type Building } from "../src/sim/building.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

/** A map that already knows the whole building, so we test only the planner. */
function fullyKnownMap(building: Building): OccupancyMap {
  const map = new OccupancyMap(PLOT);
  map.stateOf = (index) => (building.walls[index] ? "wall" : "free");
  return map;
}

const cell = (column: number, row: number) => cellIndex(PLOT, column, row);

/** A wall across the whole plot, with one gap. */
function buildingWithGap(gapRow: number, gapSize: number): Building {
  const building = emptyBuilding();
  addWall(building, 80, 0, 2, gapRow);
  addWall(building, 80, gapRow + gapSize, 2, PLOT.rows - gapRow - gapSize);
  return building;
}

describe("path planner", () => {
  it("goes straight when nothing is in the way", () => {
    const space = new DriveSpace(fullyKnownMap(emptyBuilding()));
    const path = findPath(space, cell(20, 60), cell(60, 60))!;
    expect(path).toHaveLength(41);
    expect(path.every((index) => cellFromIndex(PLOT, index).row === 60)).toBe(true);
  });

  it("finds the door and never brings the robot's body into a wall", () => {
    const building = buildingWithGap(20, 6);
    const path = findPath(new DriveSpace(fullyKnownMap(building)), cell(40, 90), cell(120, 90))!;

    expect(path).not.toBeNull();
    for (const index of path) {
      const { x, y } = cellCenter(PLOT, index);
      expect(touchesWall(building, x, y, ROBOT_RADIUS)).toBe(false);
    }
  });

  it("refuses a gap that is too narrow for the robot", () => {
    const space = new DriveSpace(fullyKnownMap(buildingWithGap(20, 4)));
    expect(findPath(space, cell(40, 20), cell(120, 20))).toBeNull();
  });

  it("does not plan through unknown space", () => {
    const map = fullyKnownMap(emptyBuilding());
    const stateOf = map.stateOf;
    map.stateOf = (index) => (cellFromIndex(PLOT, index).column === 80 ? "unknown" : stateOf(index));
    expect(findPath(new DriveSpace(map), cell(40, 60), cell(120, 60))).toBeNull();
  });

  it("can leave a spot that is too close to a wall", () => {
    const building = emptyBuilding();
    addWall(building, 80, 40, 2, 40);
    const tooClose = cell(78, 60);
    const space = new DriveSpace(fullyKnownMap(building));
    expect(space.isDrivable(tooClose)).toBe(false);
    expect(findPath(space, tooClose, cell(40, 60))).not.toBeNull();
  });

  it("finds the nearest goal by travel distance, not straight through walls", () => {
    const building = buildingWithGap(110, 6);
    const space = new DriveSpace(fullyKnownMap(building));
    const behindWall = cell(90, 20);
    const sameSide = cell(40, 20);
    const path = findCheapest(space, cell(74, 20), (index) => (index === behindWall || index === sameSide ? 0 : null))!;
    expect(path.at(-1)).toBe(sameSide);
  });

  it("stays on the allowed cells", () => {
    const space = new DriveSpace(fullyKnownMap(emptyBuilding()));
    const goal = cell(90, 60);
    const isGoal = (index: number) => (index === goal ? 0 : null);
    const pool = (index: number) => {
      const { column, row } = cellFromIndex(PLOT, index);
      return column > 70 && column < 80 && row > 40;
    };
    const path = findCheapest(space, cell(60, 60), isGoal, (index) => !pool(index))!;
    expect(path.at(-1)).toBe(goal);
    expect(path.some(pool)).toBe(false);
    expect(findCheapest(space, cell(60, 60), isGoal, () => false)).toBeNull();
  });

  it("skips a slightly closer goal when choosing it costs extra", () => {
    const space = new DriveSpace(fullyKnownMap(emptyBuilding()));
    const behind = cell(50, 60);
    const ahead = cell(75, 60);
    const choose = (extraBehind: number) =>
      findCheapest(space, cell(60, 60), (index) => (index === behind ? extraBehind : index === ahead ? 0 : null))!.at(-1);
    expect(choose(0)).toBe(behind);
    expect(choose(20)).toBe(ahead);
  });
});

describe("priority queue", () => {
  it("hands out items from lowest to highest priority", () => {
    const queue = new PriorityQueue();
    for (const value of [5, 3, 9, 1, 7, 3, 8]) queue.push(value, value);
    const order = [];
    while (queue.size > 0) order.push(queue.pop());
    expect(order).toEqual([1, 3, 3, 5, 7, 8, 9]);
  });
});
