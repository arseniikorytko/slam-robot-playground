import { cellIndex } from "../src/shared/grid.ts";
import { createEmptyBuilding, type Building } from "../src/sim/building.ts";

/** Fills a rectangle of cells with wall. */
export function addWall(building: Building, column: number, row: number, columns: number, rows: number): void {
  for (let r = row; r < row + rows; r++) {
    for (let c = column; c < column + columns; c++) {
      building.walls[cellIndex(building.shape, c, r)] = 1;
    }
  }
}

/** An empty plot with the robot in the middle, at (8, 6). */
export function emptyBuilding(): Building {
  return createEmptyBuilding();
}
