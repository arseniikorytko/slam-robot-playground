import type { OccupancyMap } from "../robot/occupancyMap.ts";
import type { Point } from "../shared/geometry.ts";
import { cellAt, cellCenter, cellFromIndex, cellIndex, distanceToCell, isInside } from "../shared/grid.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { touchesWall, type Building } from "./building.ts";

// The referee: it compares the robot's map with the real building.

export interface Score {
  /** Share of the reachable floor that is on the robot's map, from 0 to 1. */
  explored: number;
  /** Share of the plot on the robot's map that matches the real building, from 0 to 1. */
  accuracy: number;
}

export function scoreMap(building: Building, map: OccupancyMap, robotPosition: Point): Score {
  const reachable = findReachableFloor(building, robotPosition);
  const seen = reachable.filter((index) => map.stateAt(cellCenter(building.shape, index)) !== "unknown");

  let known = 0;
  let correct = 0;
  building.walls.forEach((wall, index) => {
    const state = map.stateAt(cellCenter(building.shape, index));
    if (state === "unknown") return;
    known++;
    if (state === (wall ? "wall" : "free")) correct++;
  });

  return {
    explored: reachable.length === 0 ? 1 : seen.length / reachable.length,
    accuracy: known === 0 ? 1 : correct / known,
  };
}

/** Every floor cell the robot's body can cover, starting from its position. */
export function findReachableFloor(building: Building, start: Point): number[] {
  const { shape } = building;
  const { column, row } = cellAt(shape, start);
  const startIndex = cellIndex(shape, column, row);
  const canStand = new Set([startIndex]); // a Set can grow while we loop over it
  const covered = new Set<number>();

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
        if (isUnderBody && !building.walls[near]) covered.add(near);

        const isNextDoor = Math.abs(dx) + Math.abs(dy) === 1;
        if (!isNextDoor || canStand.has(near)) continue;
        const nextCenter = cellCenter(shape, near);
        if (!touchesWall(building, nextCenter.x, nextCenter.y, ROBOT_RADIUS)) canStand.add(near);
      }
    }
  }
  return [...covered];
}
