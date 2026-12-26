import { describe, expect, it } from "vitest";
import { Mission } from "../src/sim/mission.ts";
import type { PositionEstimator } from "../src/robot/positionEstimator.ts";
import { Robot } from "../src/robot/robot.ts";
import { Simulator } from "../src/sim/simulator.ts";
import { scoreMap } from "../src/sim/scoring.ts";
import type { Building } from "../src/sim/building.ts";
import { addWall, emptyBuilding, explore } from "./helpers.ts";

/** A small house with two rooms, joined by a door. */
function twoRooms(): Building {
  const building = emptyBuilding();
  addWall(building, 40, 30, 80, 2);
  addWall(building, 40, 90, 80, 2);
  addWall(building, 40, 30, 2, 62);
  addWall(building, 118, 30, 2, 62);
  addWall(building, 90, 30, 2, 25);
  addWall(building, 90, 65, 2, 25);
  return building;
}

describe("mission with perfect wheels", () => {
  it("explores two rooms completely without crashing", () => {
    const { isFinished, simulator, robot } = explore(twoRooms(), { wheelSlip: 0 });
    const score = scoreMap(simulator.building, robot.map, simulator.truePose);
    expect(isFinished).toBe(true);
    expect(simulator.crashes).toEqual([]);
    expect(score.explored).toBeGreaterThan(0.99);
    expect(score.accuracy).toBeGreaterThan(0.99);
  });

  it("knows exactly where it is by only counting wheel turns", () => {
    const mission = new Mission(twoRooms(), { wheelSlip: 0, selfCorrection: false });
    for (let tick = 0; tick < 1000; tick++) {
      mission.tick();
      expect(mission.positionError).toBeCloseTo(0, 6);
    }
  });

  it("repeats exactly with the same seed", () => {
    const first = explore(twoRooms(), { seed: 5 }).simulator;
    const second = explore(twoRooms(), { seed: 5 }).simulator;
    expect(second.truePose).toEqual(first.truePose);
    expect(second.time).toBe(first.time);
  });

  it("continues after being boxed in and set free again", () => {
    const building = twoRooms();
    building.robotStart = { x: 6, y: 6, heading: 0 };
    const before = building.walls.slice();
    addWall(building, 52, 52, 16, 2);
    addWall(building, 52, 66, 16, 2);
    addWall(building, 52, 52, 2, 16);
    addWall(building, 66, 52, 2, 16);

    const mission = explore(building, { wheelSlip: 0 });
    expect(mission.isFinished).toBe(true);

    building.walls.set(before); // erase the box
    mission.robot.lookAgain();
    while (!mission.isFinished && mission.simulator.time < 1200) mission.tick();
    expect(scoreMap(building, mission.robot.map, mission.simulator.truePose).explored).toBeGreaterThan(0.99);
    expect(mission.simulator.crashes).toEqual([]);
  });
});

describe("mission with slipping wheels", () => {
  it("knows where it is when it corrects itself, and draws a good map", () => {
    const { isFinished, simulator, robot, positionError } = explore(twoRooms(), { wheelSlip: 0.02 });
    const score = scoreMap(simulator.building, robot.map, simulator.truePose);
    expect(isFinished).toBe(true);
    expect(simulator.crashes).toEqual([]);
    expect(positionError).toBeLessThan(0.05);
    expect(score.explored).toBeGreaterThan(0.99);
    expect(score.accuracy).toBeGreaterThan(0.97);
  });

  it("loses track of its position without self-correction, but still finishes without crashing", () => {
    const mission = explore(twoRooms(), { wheelSlip: 0.02, selfCorrection: false });
    const { simulator, robot } = mission;
    expect(mission.isFinished).toBe(true);
    expect(simulator.crashes).toEqual([]);
    expect(scoreMap(simulator.building, robot.map, simulator.truePose).accuracy).toBeLessThan(0.8);
    expect(mission.positionError).toBeGreaterThan(0.05);
  });

  it("survives believing that it is far outside its own map", () => {
    const building = twoRooms();
    const simulator = new Simulator(building, 1);
    const veryLost: PositionEstimator = {
      update: () => ({ x: -50, y: 90, heading: 1 }),
      breadcrumbs: [],
      recognized: [],
      corrections: 0,
      correctionSize: 0,
      estimateDoubt: () => 9,
      findSurePlaces: () => [{ x: 8, y: 6, heading: 0 }],
    };
    const robot = new Robot(building.shape, building.robotStart, veryLost);
    for (let tick = 0; tick < 200; tick++) simulator.move(robot.think(simulator.readSensors()));
    expect(robot.status).toBe("finished");
    expect(simulator.crashes).toEqual([]);
  });
});
