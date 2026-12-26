import { cellIndex } from "../src/shared/grid.ts";
import { createEmptyBuilding, WALL, type Building } from "../src/sim/building.ts";
import { Mission, type MissionOptions } from "../src/sim/mission.ts";

/** Fills a rectangle of cells with wall, or with another material. */
export function addWall(building: Building, column: number, row: number, columns: number, rows: number, material = WALL): void {
  for (let r = row; r < row + rows; r++) {
    for (let c = column; c < column + columns; c++) {
      building.walls[cellIndex(building.shape, c, r)] = material;
    }
  }
}

/** An empty plot with the robot in the middle, at (8, 6). */
export function emptyBuilding(): Building {
  return createEmptyBuilding();
}

/** Runs the robot until it finishes, or gives up after 20 simulated minutes. */
export function explore(building: Building, options?: MissionOptions): Mission {
  const mission = new Mission(building, options);
  while (!mission.isFinished && mission.simulator.time < 1200) mission.tick();
  return mission;
}
