import { describe, expect, it } from "vitest";
import { cellIndex } from "../src/shared/grid.ts";
import { createRandom } from "../src/shared/random.ts";
import { fromBuildingFile, GLASS, PLOT, toBuildingFile, touchesWall, WALL, type BuildingFile } from "../src/sim/building.ts";
import { scanWithLaser } from "../src/sim/laser.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

/** A glass pane at x = 9, and a wall behind it at x = 10. The robot stands at (8, 6). */
function windowInFrontOfWall() {
  const building = emptyBuilding();
  addWall(building, 90, 50, 2, 20, GLASS);
  addWall(building, 100, 50, 2, 20);
  return building;
}

describe("building files", () => {
  it("keep walls, glass, name and robot after saving and opening", () => {
    const building = windowInFrontOfWall();
    building.name = "Window";
    building.robotStart = { x: 3, y: 4, heading: 1 };
    const text = JSON.stringify(toBuildingFile(building));
    expect(fromBuildingFile(JSON.parse(text))).toEqual(building);
  });

  it("still open when they were made before there was glass", () => {
    const file = toBuildingFile(emptyBuilding());
    file.rows[60] = `#${".".repeat(50)}##${".".repeat(106)}#`;
    const { walls } = fromBuildingFile(file);
    expect(walls[cellIndex(PLOT, 51, 60)]).toBe(WALL);
    expect(walls).not.toContain(GLASS);
  });

  it("are refused with a clear message when something is missing", () => {
    expect(() => fromBuildingFile({ name: "?", rows: [] } as unknown as BuildingFile)).toThrow(/rows/);
    const file = { ...toBuildingFile(emptyBuilding()), robotStart: undefined } as unknown as BuildingFile;
    expect(() => fromBuildingFile(file)).toThrow(/robotStart/);
  });
});

describe("glass", () => {
  it("is invisible to the laser", () => {
    const building = windowInFrontOfWall();
    const scan = scanWithLaser(building, building.robotStart, createRandom(1), { beamCount: 4, maxRange: 4, noise: 0 });
    expect(scan.beams[0].hit).toBe(true);
    expect(scan.beams[0].distance).toBeCloseTo(2);
  });

  it("stops the robot's body", () => {
    expect(touchesWall(windowInFrontOfWall(), 8.9, 6, 0.2)).toBe(true);
    expect(touchesWall(windowInFrontOfWall(), 8.7, 6, 0.2)).toBe(false);
  });
});
