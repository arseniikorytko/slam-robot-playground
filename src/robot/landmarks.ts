import { cellCount, cellFromIndex, cellIndex, isInside } from "../shared/grid.ts";
import type { OccupancyMap } from "./occupancyMap.ts";

/**
 * Marks every cell that has a wall on the map within `reach` cells. Anywhere else the laser
 * sees little or nothing, so the robot can't check its position there.
 */
export function findCellsNearWalls(map: OccupancyMap, reach: number): Uint8Array {
  const { shape } = map;
  const isNear = new Uint8Array(cellCount(shape));
  let ring = map.findCells("wall");
  for (const index of ring) isNear[index] = 1;

  // Grow outwards from the walls, one ring of cells at a time.
  for (let distance = 0; distance < reach; distance++) {
    const nextRing: number[] = [];
    for (const index of ring) {
      const { column, row } = cellFromIndex(shape, index);
      for (let r = row - 1; r <= row + 1; r++) {
        for (let c = column - 1; c <= column + 1; c++) {
          if (!isInside(shape, c, r) || isNear[cellIndex(shape, c, r)]) continue;
          isNear[cellIndex(shape, c, r)] = 1;
          nextRing.push(cellIndex(shape, c, r));
        }
      }
    }
    ring = nextRing;
  }
  return isNear;
}
