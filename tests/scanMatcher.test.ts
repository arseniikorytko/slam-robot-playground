import { describe, expect, it } from "vitest";
import { matchScans } from "../src/robot/scanMatcher.ts";
import { ScanOutline } from "../src/robot/scanOutline.ts";
import { relativeTo, type Pose } from "../src/shared/geometry.ts";
import { createRandom } from "../src/shared/random.ts";
import type { Building } from "../src/sim/building.ts";
import { scanWithLaser } from "../src/sim/laser.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const random = createRandom(1);
const outlineAt = (building: Building, pose: Pose) => new ScanOutline(scanWithLaser(building, pose, random));

/** A room of 6 x 4 metres with a cupboard and a door, so it looks different everywhere. */
function room(): Building {
  const building = emptyBuilding();
  addWall(building, 50, 40, 60, 2);
  addWall(building, 50, 80, 60, 2);
  addWall(building, 50, 40, 2, 42);
  addWall(building, 108, 40, 2, 15);
  addWall(building, 108, 65, 2, 17);
  addWall(building, 70, 42, 12, 6);
  return building;
}

const FIRST: Pose = { x: 7, y: 6, heading: 0.3 };
const SECOND: Pose = { x: 7.5, y: 6.4, heading: 0.9 };

describe("scan matcher", () => {
  it("finds the exact movement from a wrong guess", () => {
    const building = room();
    const truth = relativeTo(FIRST, SECOND);
    const guess = { x: truth.x + 0.25, y: truth.y - 0.2, heading: truth.heading + 0.15 };
    const area = { distance: 0.4, angle: 0.2 };

    const match = matchScans(outlineAt(building, FIRST), outlineAt(building, SECOND), guess, area)!;

    expect(Math.abs(match.step.x - truth.x)).toBeLessThan(0.01);
    expect(Math.abs(match.step.y - truth.y)).toBeLessThan(0.01);
    expect(Math.abs(match.step.heading - truth.heading)).toBeLessThan(0.005);
  });

  it("refuses two scans from different places", () => {
    const building = room();
    addWall(building, 10, 10, 2, 60);
    addWall(building, 10, 10, 25, 2);
    addWall(building, 20, 30, 8, 8);
    const elsewhere = { x: 2.5, y: 2.2, heading: 0 };
    const area = { distance: 0.6, angle: 0.4 };
    const guess = { x: 0, y: 0, heading: 0 };
    expect(matchScans(outlineAt(building, FIRST), outlineAt(building, elsewhere), guess, area)).toBeNull();
  });

  it("knows that a corridor says nothing about how far along the robot is", () => {
    const building = emptyBuilding();
    addWall(building, 1, 50, 158, 2);
    addWall(building, 1, 68, 158, 2);
    const from = { x: 8, y: 6, heading: 0 };
    const to = { x: 8.4, y: 6, heading: 0 };
    const guess = { x: 0.4, y: 0, heading: 0 };

    const { certainty } = matchScans(outlineAt(building, from), outlineAt(building, to), guess, { distance: 0, angle: 0 })!;

    const along = certainty[0];
    const across = certainty[4];
    expect(across).toBeGreaterThan(50 * along);
  });
});
