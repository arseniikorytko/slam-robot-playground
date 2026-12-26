import { describe, expect, it } from "vitest";
import { OccupancyMap } from "../src/robot/occupancyMap.ts";
import type { Breadcrumb } from "../src/robot/positionEstimator.ts";
import { TouchMemory } from "../src/robot/touchMemory.ts";
import { distanceBetween, type Point, type Pose } from "../src/shared/geometry.ts";
import { createRandom } from "../src/shared/random.ts";
import { GLASS, PLOT, WALL, type Building } from "../src/sim/building.ts";
import { scanWithLaser } from "../src/sim/laser.ts";
import { Mission } from "../src/sim/mission.ts";
import { scoreMap } from "../src/sim/scoring.ts";
import { Simulator } from "../src/sim/simulator.ts";
import { addWall, emptyBuilding, explore } from "./helpers.ts";

describe("bumper", () => {
  /** Drives east from (8, 6) into something at x = 9. */
  function driveInto(material: number): Simulator {
    const building = emptyBuilding();
    addWall(building, 90, 50, 2, 20, material);
    const simulator = new Simulator(building, 1);
    for (let tick = 0; tick < 60; tick++) simulator.move({ speed: 0.8, turnRate: 0 });
    return simulator;
  }

  it("feels glass in front of the robot, and counts it as one bump", () => {
    const simulator = driveInto(GLASS);
    expect(simulator.readSensors().bump).toBeCloseTo(0, 1);
    expect(simulator.truePose.x).toBeCloseTo(8.8, 2);
    expect(simulator.bumps).toHaveLength(1);
    expect(simulator.crashes).toHaveLength(0);
  });

  it("counts driving into a wall as a crash", () => {
    const simulator = driveInto(WALL);
    expect(simulator.bumps).toHaveLength(0);
    expect(simulator.crashes).toHaveLength(1);
  });

  it("feels nothing after driving away", () => {
    const simulator = driveInto(GLASS);
    simulator.move({ speed: -0.3, turnRate: 0 });
    expect(simulator.readSensors().bump).toBeNull();
  });
});

describe("touch memory", () => {
  const crumbAt = (pose: Pose): Breadcrumb => ({ pose, scan: { maxRange: 4, beams: [] } });
  const draw = (memory: TouchMemory) => {
    const map = new OccupancyMap(PLOT);
    memory.drawOn(map);
    return (point: Point) => map.stateAt(point);
  };

  it("is not erased by a laser that sees straight through the glass", () => {
    const building = emptyBuilding();
    const map = new OccupancyMap(PLOT);
    const memory = new TouchMemory();
    memory.add(building.robotStart, 0, undefined);
    memory.drawOn(map);
    for (let i = 0; i < 50; i++) map.addScan(building.robotStart, scanWithLaser(building, building.robotStart, createRandom(i)));
    expect(map.stateAt({ x: 8.25, y: 6 })).toBe("glass");
    expect(map.stateAt({ x: 8.65, y: 6 })).toBe("free");
  });

  it("moves along when the breadcrumb before it is corrected", () => {
    const crumb = crumbAt({ x: 5, y: 5, heading: 0 });
    const memory = new TouchMemory();
    memory.add({ x: 6, y: 5, heading: 0 }, 0, crumb);
    crumb.pose = { x: 5, y: 7, heading: 0 };
    expect(draw(memory)({ x: 6.25, y: 7 })).toBe("glass");
    expect(draw(memory)({ x: 6.25, y: 5 })).toBe("unknown");
  });

  it("joins two touches on the same pane, but not across a door", () => {
    const touchBoth = (distance: number) => {
      const memory = new TouchMemory();
      memory.add({ x: 6, y: 5.05, heading: 0 }, 0, undefined);
      memory.add({ x: 6, y: 5.05 + distance, heading: 0 }, 0, undefined);
      return draw(memory)({ x: 6.25, y: 5.05 + distance / 2 });
    };
    expect(touchBoth(0.5)).toBe("glass");
    expect(touchBoth(0.9)).toBe("unknown");
  });
});

describe("exploring with glass", () => {
  it("feels its way along the glass until it finds the door", () => {
    const building = emptyBuilding();
    building.robotStart = { x: 5, y: 6, heading: 0 };
    addWall(building, 40, 40, 110, 2);
    addWall(building, 40, 80, 110, 2);
    addWall(building, 40, 40, 2, 42);
    addWall(building, 148, 40, 2, 42);
    addWall(building, 70, 42, 2, 28, GLASS); // the door is at the bottom
    const { isFinished, simulator, robot } = explore(building);
    const score = scoreMap(building, robot.map, simulator.truePose);
    expect(isFinished).toBe(true);
    expect(simulator.crashes).toEqual([]);
    expect(simulator.bumps.length).toBeGreaterThan(0);
    expect(score.explored).toBeGreaterThan(0.99);
    expect(score.accuracy).toBeGreaterThan(0.97);
  });

  it("wriggles out from between two panes", () => {
    const building = emptyBuilding();
    building.robotStart = { x: 5.2, y: 6.15, heading: 0 };
    // Their ends are 41 cm apart, and the robot is 40 cm wide.
    addWall(building, 49, 20, 1, 41, GLASS);
    addWall(building, 54, 62, 1, 41, GLASS);
    expect(getsAway(building)).toBe(true);
  });

  it("gives up in a glass box that is hardly bigger than itself", () => {
    const building = emptyBuilding();
    building.robotStart = { x: 5.25, y: 6.25, heading: 0.4 };
    addWall(building, 49, 59, 7, 1, GLASS);
    addWall(building, 49, 65, 7, 1, GLASS);
    addWall(building, 49, 59, 1, 7, GLASS);
    addWall(building, 55, 59, 1, 7, GLASS);
    const mission = explore(building);
    expect(mission.isFinished).toBe(true);
    expect(mission.simulator.time).toBeLessThan(20);
    expect(mission.simulator.crashes).toEqual([]);
  });

  it("turns out of a glass corner, whatever way it faces", () => {
    for (let i = 0; i < 8; i++) {
      const building = emptyBuilding();
      // Half a centimetre away from the glass on its right and below it.
      building.robotStart = { x: 4.995, y: 5.995, heading: (i * Math.PI) / 4 };
      addWall(building, 52, 40, 1, 23, GLASS);
      addWall(building, 30, 62, 23, 1, GLASS);
      expect(getsAway(building)).toBe(true);
    }
  });

  it("finds a 60 cm door in a glass wall", () => {
    const building = emptyBuilding();
    building.robotStart = { x: 5, y: 6, heading: 0 };
    addWall(building, 40, 40, 110, 2);
    addWall(building, 40, 80, 110, 2);
    addWall(building, 40, 40, 2, 42);
    addWall(building, 148, 40, 2, 42);
    addWall(building, 70, 42, 2, 30, GLASS);
    addWall(building, 70, 78, 2, 2, GLASS);
    const { robot, simulator } = explore(building);
    expect(scoreMap(building, robot.map, simulator.truePose).explored).toBeGreaterThan(0.99);
  });

  it("forgets the glass when the building was changed afterwards", () => {
    const building = emptyBuilding();
    building.robotStart = { x: 5, y: 6, heading: 0 };
    addWall(building, 70, 1, 2, 118, GLASS);
    const mission = explore(building);
    const { robot } = mission;
    expect(robot.map.findCells("glass").length).toBeGreaterThan(0);
    robot.lookAgain();
    expect(robot.map.findCells("glass")).toEqual([]);
  });
});

/** Does the robot get at least a metre away from its start within 15 seconds? */
function getsAway(building: Building): boolean {
  const mission = new Mission(building, { seed: 1 });
  while (!mission.isFinished && mission.simulator.time < 15) {
    mission.tick();
    if (distanceBetween(mission.simulator.truePose, building.robotStart) > 1) return true;
  }
  return false;
}
