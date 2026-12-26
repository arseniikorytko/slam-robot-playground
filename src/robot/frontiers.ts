import { cellCenter, cellCount, cellFromIndex, cellIndex, isInside, type GridShape } from "../shared/grid.ts";
import { distanceBetween } from "../shared/geometry.ts";
import { walkRay } from "../shared/raycast.ts";
import type { OccupancyMap } from "./occupancyMap.ts";

/** From this close, the robot gets a good look at a frontier. In metres. */
const VIEW_DISTANCE = 0.5;
/** Shorter edges are gaps of 20 cm or less, far too narrow for the robot. */
const MIN_FRONTIER_CELLS = 3;

/**
 * The frontiers: free cells that touch unknown space, so there is something new
 * to see there. The robot is done when it can't reach any more of them.
 */
export class Frontiers {
  private readonly map: OccupancyMap;
  private readonly isFrontier: Uint8Array;
  private readonly isNearFrontier: Uint8Array;

  /** `ignored` holds cells the robot already looked at closely without learning anything. */
  constructor(map: OccupancyMap, ignored: ReadonlySet<number>) {
    this.map = map;
    this.isFrontier = findFrontierCells(map, ignored);
    this.isNearFrontier = markSurroundings(map.shape, this.isFrontier);
  }

  /** Can the robot see a frontier up close from this cell? */
  isGoodViewpoint(index: number): boolean {
    return this.isNearFrontier[index] === 1 && this.visibleFrom(index).length > 0;
  }

  /** All frontier cells close to this cell, without a wall in between. */
  visibleFrom(index: number): number[] {
    const { shape } = this.map;
    return cellsAround(shape, index).filter((cell) => this.isFrontier[cell] === 1 && this.canSee(index, cell));
  }

  private canSee(from: number, to: number): boolean {
    const { shape } = this.map;
    const start = cellCenter(shape, from);
    const end = cellCenter(shape, to);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    let isBlocked = false;
    walkRay(shape, start.x, start.y, angle, distanceBetween(start, end), (index) => {
      isBlocked = this.map.stateOf(index) === "wall";
      return isBlocked;
    });
    return !isBlocked;
  }
}

function findFrontierCells(map: OccupancyMap, ignored: ReadonlySet<number>): Uint8Array {
  const { shape } = map;
  const isFrontier = new Uint8Array(cellCount(shape));
  for (let index = 0; index < isFrontier.length; index++) {
    if (map.stateOf(index) !== "free" || ignored.has(index)) continue;
    const { column, row } = cellFromIndex(shape, index);
    const isUnknown = (c: number, r: number) =>
      isInside(shape, c, r) && map.stateOf(cellIndex(shape, c, r)) === "unknown";
    const touchesUnknown =
      isUnknown(column + 1, row) || isUnknown(column - 1, row) || isUnknown(column, row + 1) || isUnknown(column, row - 1);
    if (touchesUnknown) isFrontier[index] = 1;
  }
  removeTinyGroups(shape, isFrontier);
  return isFrontier;
}

function removeTinyGroups(shape: GridShape, isFrontier: Uint8Array): void {
  const visited = new Uint8Array(isFrontier.length);
  for (let first = 0; first < isFrontier.length; first++) {
    if (!isFrontier[first] || visited[first]) continue;
    const group = [first];
    visited[first] = 1;
    for (const index of group) {
      const { column, row } = cellFromIndex(shape, index);
      for (let r = row - 1; r <= row + 1; r++) {
        for (let c = column - 1; c <= column + 1; c++) {
          if (!isInside(shape, c, r)) continue;
          const next = cellIndex(shape, c, r);
          if (!isFrontier[next] || visited[next]) continue;
          visited[next] = 1;
          group.push(next); // the outer loop will reach it too
        }
      }
    }
    if (group.length < MIN_FRONTIER_CELLS) for (const index of group) isFrontier[index] = 0;
  }
}

function markSurroundings(shape: GridShape, isFrontier: Uint8Array): Uint8Array {
  const marked = new Uint8Array(isFrontier.length);
  isFrontier.forEach((value, index) => {
    if (value) for (const near of cellsAround(shape, index)) marked[near] = 1;
  });
  return marked;
}

/** All cells within viewing distance. */
function cellsAround(shape: GridShape, index: number): number[] {
  const { column, row } = cellFromIndex(shape, index);
  const reach = Math.floor(VIEW_DISTANCE / shape.cellSize);
  const cells: number[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const isClose = dx * dx + dy * dy <= reach * reach;
      if (isClose && isInside(shape, column + dx, row + dy)) cells.push(cellIndex(shape, column + dx, row + dy));
    }
  }
  return cells;
}
