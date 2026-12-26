import type { Pose } from "../shared/geometry.ts";
import { cellAt, cellCount, cellFromIndex, cellIndex, isInside, type GridShape } from "../shared/grid.ts";

/** Every building is drawn on the same plot of land: 16 x 12 metres. */
export const PLOT: GridShape = { columns: 160, rows: 120, cellSize: 0.1 };

/** The real world. Only the simulator, the scoring and the left panel may use it. */
export interface Building {
  name: string;
  shape: GridShape;
  /** One entry per cell: 1 is wall, 0 is open floor. */
  walls: Uint8Array;
  robotStart: Pose;
}

/** How a building looks in a .json file. Each row is text: "#" is wall, "." is floor. */
export interface BuildingFile {
  name: string;
  robotStart: Pose;
  rows: string[];
}

export function createEmptyBuilding(): Building {
  const building: Building = {
    name: "My building",
    shape: PLOT,
    walls: new Uint8Array(cellCount(PLOT)),
    robotStart: { x: 8, y: 6, heading: 0 },
  };
  addFence(building);
  return building;
}

/** The outer edge of the plot is always wall, so the robot can't leave the world. */
export function isFence(shape: GridShape, column: number, row: number): boolean {
  return column === 0 || row === 0 || column === shape.columns - 1 || row === shape.rows - 1;
}

function addFence({ shape, walls }: Building): void {
  for (let index = 0; index < walls.length; index++) {
    const { column, row } = cellFromIndex(shape, index);
    if (isFence(shape, column, row)) walls[index] = 1;
  }
}

/** Would a disc of this radius, centred here, overlap a wall? */
export function touchesWall(building: Building, x: number, y: number, radius: number): boolean {
  const { shape, walls } = building;
  const from = cellAt(shape, { x: x - radius, y: y - radius });
  const to = cellAt(shape, { x: x + radius, y: y + radius });

  for (let row = from.row; row <= to.row; row++) {
    for (let column = from.column; column <= to.column; column++) {
      const isWall = !isInside(shape, column, row) || walls[cellIndex(shape, column, row)] === 1;
      if (isWall && distanceToCell(shape, column, row, x, y) < radius) return true;
    }
  }
  return false;
}

/** Distance from a point to the closest spot of a square cell. */
export function distanceToCell(shape: GridShape, column: number, row: number, x: number, y: number): number {
  const left = column * shape.cellSize;
  const top = row * shape.cellSize;
  const dx = Math.max(left - x, 0, x - (left + shape.cellSize));
  const dy = Math.max(top - y, 0, y - (top + shape.cellSize));
  return Math.hypot(dx, dy);
}

export function toBuildingFile({ name, shape, walls, robotStart }: Building): BuildingFile {
  const rows: string[] = [];
  for (let row = 0; row < shape.rows; row++) {
    const cells = walls.subarray(row * shape.columns, (row + 1) * shape.columns);
    rows.push(Array.from(cells, (cell) => (cell === 1 ? "#" : ".")).join(""));
  }
  return { name, robotStart, rows };
}

/** Reads a building file. Throws a readable error if the file isn't a valid building. */
export function fromBuildingFile(file: BuildingFile): Building {
  const { rows, robotStart } = file ?? {};
  const isRightSize =
    Array.isArray(rows) &&
    rows.length === PLOT.rows &&
    rows.every((row) => typeof row === "string" && row.length === PLOT.columns);
  if (!isRightSize) {
    throw new Error(`A building needs ${PLOT.rows} rows of ${PLOT.columns} characters.`);
  }
  const hasStart = [robotStart?.x, robotStart?.y, robotStart?.heading].every(Number.isFinite);
  if (!hasStart) throw new Error("A building needs a robotStart with x, y and heading.");

  const building: Building = {
    name: String(file.name ?? "Untitled"),
    shape: PLOT,
    walls: Uint8Array.from(rows.join(""), (character) => (character === "#" ? 1 : 0)),
    robotStart: { ...robotStart },
  };
  addFence(building);
  return building;
}
