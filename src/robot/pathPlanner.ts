import { cellCount, cellFromIndex, cellIndex, isInside } from "../shared/grid.ts";
import type { DriveSpace } from "./driveSpace.ts";
import { PriorityQueue } from "./priorityQueue.ts";

const NEIGHBOURS = [
  { dx: 1, dy: 0, length: 1 },
  { dx: -1, dy: 0, length: 1 },
  { dx: 0, dy: 1, length: 1 },
  { dx: 0, dy: -1, length: 1 },
  { dx: 1, dy: 1, length: Math.SQRT2 },
  { dx: 1, dy: -1, length: Math.SQRT2 },
  { dx: -1, dy: 1, length: Math.SQRT2 },
  { dx: -1, dy: -1, length: Math.SQRT2 },
];

/** A list of cell indexes, from the start to the goal. */
export type Path = number[];

/** A*: the best path to a known goal. It searches in the direction of the goal first. */
export function findPath(space: DriveSpace, start: number, goal: number): Path | null {
  const target = cellFromIndex(space.shape, goal);
  const distanceLeft = (index: number) => {
    const { column, row } = cellFromIndex(space.shape, index);
    const dx = Math.abs(column - target.column);
    const dy = Math.abs(row - target.row);
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  return search(space, start, (index) => index === goal, distanceLeft);
}

/** The path to the closest cell that counts as a goal. Without one target, it searches in all directions. */
export function findNearest(space: DriveSpace, start: number, isGoal: (index: number) => boolean): Path | null {
  return search(space, start, isGoal, () => 0);
}

function search(
  space: DriveSpace,
  start: number,
  isGoal: (index: number) => boolean,
  estimateCostLeft: (index: number) => number,
): Path | null {
  const { shape } = space;
  const costSoFar = new Float64Array(cellCount(shape)).fill(Infinity);
  const cameFrom = new Int32Array(cellCount(shape)).fill(-1);
  const done = new Uint8Array(cellCount(shape));
  const queue = new PriorityQueue();

  costSoFar[start] = 0;
  queue.push(start, estimateCostLeft(start));

  while (queue.size > 0) {
    const current = queue.pop();
    if (done[current]) continue;
    done[current] = 1;
    if (isGoal(current)) return tracePath(cameFrom, current);

    const { column, row } = cellFromIndex(shape, current);
    for (const { dx, dy, length } of NEIGHBOURS) {
      if (!isInside(shape, column + dx, row + dy)) continue;
      const next = cellIndex(shape, column + dx, row + dy);
      if (done[next] || !space.canStep(current, next)) continue;

      const cost = costSoFar[current] + length * space.costOf(next);
      if (cost >= costSoFar[next]) continue;
      costSoFar[next] = cost;
      cameFrom[next] = current;
      queue.push(next, cost + estimateCostLeft(next));
    }
  }
  return null;
}

function tracePath(cameFrom: Int32Array, goal: number): Path {
  const path = [goal];
  while (cameFrom[path[path.length - 1]] !== -1) path.push(cameFrom[path[path.length - 1]]);
  return path.reverse();
}
