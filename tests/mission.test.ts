import { describe, expect, it } from "vitest";
import { Mission } from "../src/sim/mission.ts";
import { scoreMap } from "../src/sim/scoring.ts";
import type { Building } from "../src/sim/building.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

function explore(building: Building, seed?: number): Mission {
  const mission = new Mission(building, seed);
  while (!mission.isFinished && mission.simulator.time < 1200) mission.tick();
  return mission;
}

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

describe("mission", () => {
  it("explores two rooms completely without crashing", () => {
    const { isFinished, simulator, robot } = explore(twoRooms());
    const score = scoreMap(simulator.building, robot.map, simulator.truePose);
    expect(isFinished).toBe(true);
    expect(simulator.crashes).toEqual([]);
    expect(score.explored).toBeGreaterThan(0.99);
    expect(score.accuracy).toBeGreaterThan(0.99);
  });

  it("knows exactly where it is in Stage 1", () => {
    const { robot, simulator } = explore(twoRooms());
    robot.think(simulator.readSensors());
    expect(robot.pose.x).toBeCloseTo(simulator.truePose.x, 6);
    expect(robot.pose.y).toBeCloseTo(simulator.truePose.y, 6);
  });

  it("repeats exactly with the same seed", () => {
    const first = explore(twoRooms(), 5).simulator;
    const second = explore(twoRooms(), 5).simulator;
    expect(second.truePose).toEqual(first.truePose);
    expect(second.time).toBe(first.time);
  });
});
