import { describe, expect, it } from "vitest";
import { OccupancyMap } from "../src/robot/occupancyMap.ts";
import { addBorder, cellAt, cellCenter, cellCount, cellIndex, isInside } from "../src/shared/grid.ts";
import { PLOT, type Building } from "../src/sim/building.ts";
import { scoreMap } from "../src/sim/scoring.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const ROBOT = { x: 8, y: 6 };

/** A room with a thick block in it, and a sealed box that the laser can't look into. */
function room(): Building {
  const building = emptyBuilding();
  addWall(building, 40, 30, 80, 2);
  addWall(building, 40, 90, 80, 2);
  addWall(building, 40, 30, 2, 62);
  addWall(building, 118, 30, 2, 62);
  addWall(building, 55, 45, 10, 10);
  addWall(building, 95, 60, 12, 12);
  for (let row = 63; row < 69; row++) {
    for (let column = 98; column < 104; column++) building.walls[cellIndex(PLOT, column, row)] = 0;
  }
  return building;
}

/** Draws the building on a robot's map, moved by some metres. `change` can edit the drawing. */
function drawMap(building: Building, shiftX = 0, shiftY = 0, change?: (cells: Map<number, "wall" | "free">) => void) {
  const map = new OccupancyMap(addBorder(PLOT, 16, 12));
  const cells = new Map<number, "wall" | "free">();
  for (let index = 0; index < cellCount(map.shape); index++) {
    const { x, y } = cellCenter(map.shape, index);
    const { column, row } = cellAt(PLOT, { x: x - shiftX, y: y - shiftY });
    if (!isInside(PLOT, column, row)) continue;
    // The robot never sees what is outside the room or inside the sealed box.
    if (column < 40 || column >= 120 || row < 30 || row >= 92) continue;
    if (column > 95 && column < 106 && row > 60 && row < 71) continue;
    cells.set(index, building.walls[cellIndex(PLOT, column, row)] ? "wall" : "free");
  }
  change?.(cells);
  map.stateOf = (index) => cells.get(index) ?? "unknown";
  map.knownCells = cells.size;
  return map;
}

/** Real robots only draw the surfaces, so remove the insides that `drawMap` copied. */
function onlySurfaces(cells: Map<number, "wall" | "free">): void {
  const { columns } = addBorder(PLOT, 16, 12);
  const isFree = (index: number) => cells.get(index) === "free";
  const inside = [...cells.keys()].filter(
    (index) => !isFree(index) && ![index - 1, index + 1, index - columns, index + columns].some(isFree),
  );
  for (const index of inside) cells.delete(index);
}

const scoreOf = (map: OccupancyMap) => scoreMap(room(), map, ROBOT);

describe("map accuracy", () => {
  it("gives a perfect map full marks, without asking for the insides of thick walls", () => {
    const score = scoreOf(drawMap(room(), 0, 0, onlySurfaces));
    expect(score).toMatchObject({ explored: 1, foundWalls: 1, trueWalls: 1, accuracy: 1 });
  });

  it.each([0.05, 0.1])("still gives a high score when the map is %s m off", (shift) => {
    expect(scoreOf(drawMap(room(), shift, shift, onlySurfaces)).accuracy).toBeGreaterThan(0.93);
  });

  it("gives a low score when the map is 30 cm off", () => {
    expect(scoreOf(drawMap(room(), 0.3, 0.3, onlySurfaces)).accuracy).toBeLessThan(0.2);
  });

  it("takes points for walls that are missing", () => {
    const building = room();
    addWall(building, 72, 32, 2, 40); // the robot saw this area, but didn't draw the wall
    const score = scoreMap(building, drawMap(room(), 0, 0, onlySurfaces), ROBOT);
    expect(score.foundWalls).toBeLessThan(0.85);
    expect(score.accuracy).toBeLessThan(0.93);
  });

  it("takes points for invented walls, also outside the plot", () => {
    const { shape } = drawMap(room());
    const invent = (column: number) =>
      drawMap(room(), 0, 0, (cells) => {
        onlySurfaces(cells);
        for (let row = 50; row < 100; row++) cells.set(cellIndex(shape, column, row), "wall");
      });
    const good = scoreOf(drawMap(room(), 0, 0, onlySurfaces));
    const inTheRoom = scoreOf(invent(100));
    const outsideThePlot = scoreOf(invent(3));
    expect(inTheRoom.trueWalls).toBeLessThan(good.trueWalls - 0.05);
    expect(outsideThePlot.trueWalls).toBeLessThan(good.trueWalls - 0.05);
    expect(outsideThePlot.foundWalls).toBe(1);
  });

  it("does not take points for areas that are not explored yet", () => {
    const halfSeen = drawMap(room(), 0, 0, (cells) => {
      onlySurfaces(cells);
      for (const index of cells.keys()) if (cellCenter(addBorder(PLOT, 16, 12), index).x > 9) cells.delete(index);
    });
    const score = scoreOf(halfSeen);
    expect(score.explored).toBeLessThan(0.75);
    expect(score.accuracy).toBeGreaterThan(0.98);
  });

  it("gives an empty map nothing", () => {
    const score = scoreOf(new OccupancyMap(addBorder(PLOT, 16, 12)));
    expect(score.explored).toBe(0);
    expect(score.accuracy).toBe(0);
  });
});
