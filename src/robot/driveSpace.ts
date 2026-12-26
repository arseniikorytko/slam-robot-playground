import { cellCount, cellFromIndex, cellIndex, isInside, type GridShape } from "../shared/grid.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import type { OccupancyMap } from "./occupancyMap.ts";

/** Closest the robot's centre may come to a wall: its own radius plus a little spare room. */
const MIN_CLEARANCE = ROBOT_RADIUS + 0.01;
/** Beyond this distance, walls no longer matter to the planner. */
const COMFORTABLE_CLEARANCE = 0.5;
/** How strongly the robot prefers the middle of a corridor over hugging a wall. */
const WALL_PENALTY = 3;

/**
 * Tells the planner where the robot's centre can go. Every wall is treated as
 * thicker by the robot's own size, so the planner can think of the robot as a dot.
 */
export class DriveSpace {
  readonly shape: GridShape;
  private readonly map: OccupancyMap;
  /** Distance from each cell's centre to the nearest known wall, in metres. */
  private readonly clearance: Float32Array;

  constructor(map: OccupancyMap) {
    this.map = map;
    this.shape = map.shape;
    this.clearance = measureClearance(map);
  }

  isDrivable(index: number): boolean {
    return this.clearance[index] >= MIN_CLEARANCE && this.map.stateOf(index) === "free";
  }

  /** Can the robot move between two neighbouring cells? */
  canStep(from: number, to: number): boolean {
    if (this.isDrivable(to)) return true;
    // If the robot is somehow too close to a wall, it may still move away from it.
    const isEscaping = !this.isDrivable(from) && this.clearance[to] > this.clearance[from];
    return isEscaping && this.map.stateOf(to) === "free";
  }

  /** How unpleasant a cell is to drive through: 1 in the open, more near walls. */
  costOf(index: number): number {
    const closeness = 1 - this.clearance[index] / COMFORTABLE_CLEARANCE;
    return 1 + WALL_PENALTY * Math.max(0, closeness);
  }
}

function measureClearance(map: OccupancyMap): Float32Array {
  const { shape } = map;
  const clearance = new Float32Array(cellCount(shape)).fill(COMFORTABLE_CLEARANCE);
  const surroundings = distancesAroundWall(shape.cellSize);

  for (let index = 0; index < clearance.length; index++) {
    if (map.stateOf(index) !== "wall") continue;
    const { column, row } = cellFromIndex(shape, index);
    for (const { dx, dy, distance } of surroundings) {
      if (!isInside(shape, column + dx, row + dy)) continue;
      const near = cellIndex(shape, column + dx, row + dy);
      if (distance < clearance[near]) clearance[near] = distance;
    }
  }
  return clearance;
}

/** How far the cells around a wall cell are from its edge. The same for every wall, so worked out once. */
function distancesAroundWall(cellSize: number): { dx: number; dy: number; distance: number }[] {
  const reach = Math.ceil(COMFORTABLE_CLEARANCE / cellSize);
  const cells = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const gapX = Math.max(0, Math.abs(dx) - 0.5);
      const gapY = Math.max(0, Math.abs(dy) - 0.5);
      const distance = Math.hypot(gapX, gapY) * cellSize;
      if (distance < COMFORTABLE_CLEARANCE) cells.push({ dx, dy, distance });
    }
  }
  return cells;
}
