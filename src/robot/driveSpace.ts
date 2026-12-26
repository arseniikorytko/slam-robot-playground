import { distanceBetween, type Point } from "../shared/geometry.ts";
import { cellAt, cellCount, cellFromIndex, cellIndex, isInside, type GridShape } from "../shared/grid.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import type { OccupancyMap } from "./occupancyMap.ts";

/**
 * Closest the robot's centre may come to a wall: its own radius plus 2 cm of spare room.
 * With less, laser noise makes the emergency stop block paths that were just planned.
 */
const MIN_CLEARANCE = ROBOT_RADIUS + 0.02;
/** Shortcuts across the path need a little more room, so they never cut a corner too closely. */
const SHORTCUT_CLEARANCE = MIN_CLEARANCE + 0.01;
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

  /** Is there enough room for the robot everywhere along this straight line? */
  isLineClear(from: Point, to: Point): boolean {
    const steps = Math.ceil(distanceBetween(from, to) / 0.02);
    for (let step = 0; step <= steps; step++) {
      const progress = steps === 0 ? 0 : step / steps;
      const point = { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
      if (!this.isPointClear(point)) return false;
    }
    return true;
  }

  /** Measures from the exact point, not from the middle of its cell. */
  private isPointClear(point: Point): boolean {
    const { cellSize } = this.shape;
    const { column, row } = cellAt(this.shape, point);
    const index = cellIndex(this.shape, column, row);
    if (this.map.stateOf(index) !== "free") return false;
    // A point is at most this far from the middle of its cell, so often one look is enough.
    if (this.clearance[index] >= SHORTCUT_CLEARANCE + cellSize * Math.SQRT1_2) return true;

    const reach = Math.ceil(SHORTCUT_CLEARANCE / cellSize);
    for (let r = row - reach; r <= row + reach; r++) {
      for (let c = column - reach; c <= column + reach; c++) {
        if (!isInside(this.shape, c, r) || this.map.stateOf(cellIndex(this.shape, c, r)) !== "wall") continue;
        const gapX = Math.max(c * cellSize - point.x, 0, point.x - (c + 1) * cellSize);
        const gapY = Math.max(r * cellSize - point.y, 0, point.y - (r + 1) * cellSize);
        if (Math.hypot(gapX, gapY) < SHORTCUT_CLEARANCE) return false;
      }
    }
    return true;
  }

  /** This cell or the neighbour that is furthest from any wall. */
  roomiestCellNear(index: number): number {
    const { column, row } = cellFromIndex(this.shape, index);
    let best = index;
    for (let r = row - 1; r <= row + 1; r++) {
      for (let c = column - 1; c <= column + 1; c++) {
        if (!isInside(this.shape, c, r)) continue;
        const cell = cellIndex(this.shape, c, r);
        if (this.map.stateOf(cell) === "free" && this.clearance[cell] > this.clearance[best]) best = cell;
      }
    }
    return best;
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
