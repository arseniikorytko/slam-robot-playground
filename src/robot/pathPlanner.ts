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
  return search(space, start, (index) => (index === goal ? 0 : null), distanceLeft);
}

/**
 * The path to the cheapest goal. Without one target, it searches in all directions.
 * `goalCost` returns null for cells that are no goal, and otherwise what choosing it
 * costs on top of driving there. The path only uses cells for which `isAllowed` is true.
 */
export function findCheapest(
  space: DriveSpace,
  start: number,
  goalCost: (index: number) => number | null,
  isAllowed: (index: number) => boolean = () => true,
): Path | null {
  return search(space, start, goalCost, () => 0, isAllowed);
}

function search(
  space: DriveSpace,
  start: number,
  goalCost: (index: number) => number | null,
  estimateCostLeft: (index: number) => number,
  isAllowed: (index: number) => boolean = () => true,
): Path | null {
  const { shape } = space;
  const costSoFar = new Float64Array(cellCount(shape)).fill(Infinity);
  const cameFrom = new Int32Array(cellCount(shape)).fill(-1);
  const done = new Uint8Array(cellCount(shape));
  const queue = new PriorityQueue();

  let best: number | null = null;
  let bestCost = Infinity;

  costSoFar[start] = 0;
  queue.push(start, estimateCostLeft(start));

  while (queue.size > 0) {
    const current = queue.pop();
    if (done[current]) continue;
    done[current] = 1;
    // Cells come out in order of cost, so from here on nothing can beat the best goal.
    if (costSoFar[current] + estimateCostLeft(current) >= bestCost) break;
    const extra = goalCost(current);
    if (extra !== null && costSoFar[current] + extra < bestCost) {
      best = current;
      bestCost = costSoFar[current] + extra;
    }

    const { column, row } = cellFromIndex(shape, current);
    for (const { dx, dy, length } of NEIGHBOURS) {
      if (!isInside(shape, column + dx, row + dy)) continue;
      const next = cellIndex(shape, column + dx, row + dy);
      if (done[next] || !isAllowed(next) || !space.canStep(current, next)) continue;

      const cost = costSoFar[current] + length * space.costOf(next);
      if (cost >= costSoFar[next]) continue;
      costSoFar[next] = cost;
      cameFrom[next] = current;
      queue.push(next, cost + estimateCostLeft(next));
    }
  }
  return best === null ? null : tracePath(cameFrom, best);
}

function tracePath(cameFrom: Int32Array, goal: number): Path {
  const path = [goal];
  while (cameFrom[path[path.length - 1]] !== -1) path.push(cameFrom[path[path.length - 1]]);
  return path.reverse();
}
