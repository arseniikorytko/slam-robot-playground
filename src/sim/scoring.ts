import type { OccupancyMap } from "../robot/occupancyMap.ts";
import type { Point } from "../shared/geometry.ts";
import { cellAt, cellCenter, cellFromIndex, cellIndex, distanceToCell, isInside } from "../shared/grid.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { FLOOR, GLASS, touchesWall, type Building } from "./building.ts";
import { findVisibleWalls } from "./visibleWalls.ts";

// The referee: it compares the robot's map with the real building.

export interface Score {
  /** Share of the reachable floor that is on the robot's map, from 0 to 1. */
  explored: number;
  /** The size of the reachable floor, in square metres. */
  floorArea: number;
  /** Share of the real walls that the robot drew in the right place. Only counts explored areas. */
  foundWalls: number;
  /** Share of the walls on the robot's map that really exist there. */
  trueWalls: number;
  /** Both wall scores in one number (F1). Drawing too few or too many walls costs points. */
  accuracy: number;
}

/** A drawn wall may be one cell (10 cm) off. Diagonal neighbours are further away than that. */
const WITHIN_TOLERANCE = [
  { dx: 0, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];

export function scoreMap(building: Building, map: OccupancyMap, robotPosition: Point): Score {
  const { canStand, reachable } = findReachableFloor(building, robotPosition);
  const seen = reachable.filter((index) => map.stateAt(cellCenter(building.shape, index)) !== "unknown");
  return {
    explored: share(seen.length, reachable.length),
    floorArea: reachable.length * building.shape.cellSize ** 2,
    ...scoreWalls(building, map, findVisibleWalls(building, canStand)),
  };
}

function scoreWalls(building: Building, map: OccupancyMap, realWalls: ReadonlySet<number>): Omit<Score, "explored" | "floorArea"> {
  if (map.knownCells === 0) return { foundWalls: 0, trueWalls: 0, accuracy: 0 };
  const { shape } = building;
  const nearby = ({ x, y }: Point) =>
    WITHIN_TOLERANCE.map(({ dx, dy }) => ({ x: x + dx * shape.cellSize, y: y + dy * shape.cellSize }));

  // Walls in areas the robot hasn't seen yet don't count here. That is what `explored` is for.
  const expected = [...realWalls]
    .map((index) => nearby(cellCenter(shape, index)))
    .filter((spots) => spots.some((spot) => map.stateAt(spot) !== "unknown"));
  const found = expected.filter((spots) => spots.some((spot) => map.stateAt(spot) === "wall"));

  // Glass counts as real when the robot drew it, but missing it costs nothing: the laser can't see it.
  const isRealWall = (spot: Point) => {
    const { column, row } = cellAt(shape, spot);
    if (!isInside(shape, column, row)) return false;
    const index = cellIndex(shape, column, row);
    return realWalls.has(index) || building.walls[index] === GLASS;
  };
  const drawn = [...map.findCells("wall"), ...map.findCells("glass")];
  const real = drawn.filter((index) => nearby(cellCenter(map.shape, index)).some(isRealWall));

  const foundWalls = share(found.length, expected.length);
  const trueWalls = share(real.length, drawn.length);
  return { foundWalls, trueWalls, accuracy: share(2 * foundWalls * trueWalls, foundWalls + trueWalls, 0) };
}

/** `ifNothing` is the answer when there was nothing to get right or wrong. */
function share(part: number, whole: number, ifNothing = 1): number {
  return whole === 0 ? ifNothing : part / whole;
}

export interface ReachableFloor {
  /** Cells where the middle of the robot can be. */
  canStand: ReadonlySet<number>;
  /** Every floor cell the robot's body can cover. */
  reachable: number[];
}

/** Everywhere the robot can go, starting from its position. */
export function findReachableFloor(building: Building, start: Point): ReachableFloor {
  const { shape } = building;
  const { column, row } = cellAt(shape, start);
  const startIndex = cellIndex(shape, column, row);
  const canStand = new Set([startIndex]); // a Set can grow while we loop over it
  const covered = new Set<number>();
  const isFree = (c: number, r: number) => {
    const { x, y } = cellCenter(shape, cellIndex(shape, c, r));
    return !touchesWall(building, x, y, ROBOT_RADIUS);
  };
  // Pressed into a corner, the robot is not in the middle of its cell. Then the way out can be diagonal.
  if (!isFree(column, row)) {
    for (const [c, r] of [[column - 1, row - 1], [column + 1, row - 1], [column - 1, row + 1], [column + 1, row + 1]]) {
      if (isInside(shape, c, r) && isFree(c, r)) canStand.add(cellIndex(shape, c, r));
    }
  }

  for (const index of canStand) {
    const center = cellCenter(shape, index);
    const here = cellFromIndex(shape, index);
    const reach = Math.ceil(ROBOT_RADIUS / shape.cellSize);

    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const c = here.column + dx;
        const r = here.row + dy;
        if (!isInside(shape, c, r)) continue;
        const near = cellIndex(shape, c, r);
        const isUnderBody = distanceToCell(shape, c, r, center.x, center.y) < ROBOT_RADIUS;
        if (isUnderBody && building.walls[near] === FLOOR) covered.add(near);

        const isNextDoor = Math.abs(dx) + Math.abs(dy) === 1;
        if (!isNextDoor || canStand.has(near)) continue;
        if (isFree(c, r)) canStand.add(near);
      }
    }
  }
  return { canStand, reachable: [...covered] };
}
