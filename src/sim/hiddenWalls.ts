import type { Point } from "../shared/geometry.ts";
import { FLOOR, GLASS, type Building } from "./building.ts";
import { findReachableFloor } from "./scoring.ts";
import { findVisibleWalls } from "./visibleWalls.ts";

/** A few hidden cells in a corner are normal. From this many on, a real piece of the building is missing. */
const MIN_HIDDEN_CELLS = 10;

/**
 * Walls that the robot can never map, only because glass keeps it too far away.
 * That would be an unfair building: the robot can't even know that something is missing.
 * Glass with a door in it, or glass that the laser can look through to the walls behind, is fine.
 */
export function findWallsHiddenByGlass(building: Building, robotPosition: Point): number[] {
  if (!building.walls.includes(GLASS)) return [];
  const withoutGlass = { ...building, walls: building.walls.map((cell) => (cell === GLASS ? FLOOR : cell)) };
  const visible = findVisibleFrom(building, robotPosition);
  const hidden = [...findVisibleFrom(withoutGlass, robotPosition)].filter((index) => !visible.has(index));
  return hidden.length < MIN_HIDDEN_CELLS ? [] : hidden;
}

function findVisibleFrom(building: Building, position: Point): Set<number> {
  return findVisibleWalls(building, findReachableFloor(building, position).canStand);
}
