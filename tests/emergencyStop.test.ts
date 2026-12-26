import { describe, expect, it } from "vitest";
import { canBrakeAfter, EmergencyStop } from "../src/robot/emergencyStop.ts";
import { createRandom } from "../src/shared/random.ts";
import { TICK_SECONDS, type DriveCommand } from "../src/shared/robotInterface.ts";
import type { Building } from "../src/sim/building.ts";
import { scanWithLaser } from "../src/sim/laser.ts";
import { Simulator } from "../src/sim/simulator.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const FULL_SPEED = { speed: 0.8, turnRate: 0 };
const scanOf = (building: Building) => scanWithLaser(building, building.robotStart, createRandom(1));

/** Drives with the reflex but without any map, and returns the simulator afterwards. */
function drive(building: Building, seed: number, commandAt: (tick: number) => DriveCommand): Simulator {
  const simulator = new Simulator(building, seed);
  const reflex = new EmergencyStop();
  for (let tick = 0; tick < 200; tick++) {
    const { scan, wheels } = simulator.readSensors();
    simulator.move(reflex.check(commandAt(tick), scan, wheels.distance / TICK_SECONDS));
  }
  return simulator;
}

describe("emergency stop", () => {
  it("stops for a wall straight ahead", () => {
    const building = emptyBuilding();
    addWall(building, 83, 50, 2, 20); // 30 cm from the robot's centre, 10 cm from its body
    expect(canBrakeAfter(FULL_SPEED, scanOf(building), 0.8)).toBe(false);
  });

  it("ignores walls far ahead, beside and behind", () => {
    const building = emptyBuilding();
    addWall(building, 110, 50, 2, 20); // 3 m ahead
    addWall(building, 70, 56, 20, 1); // beside, 10 cm from the body
    addWall(building, 76, 50, 1, 20); // behind
    expect(canBrakeAfter(FULL_SPEED, scanOf(building), 0.8)).toBe(true);
  });

  it("never blocks turning on the spot", () => {
    const building = emptyBuilding();
    addWall(building, 83, 50, 2, 20);
    expect(canBrakeAfter({ speed: 0, turnRate: 1 }, scanOf(building), 0)).toBe(true);
  });

  it("notices a wall beside the robot when it turns while still rolling", () => {
    const building = emptyBuilding();
    addWall(building, 81, 62, 2, 1); // front right, 4 cm outside the straight path
    building.robotStart.y = 5.96;
    expect(canBrakeAfter({ speed: 0, turnRate: 0 }, scanOf(building), 0.8)).toBe(true);
    expect(canBrakeAfter({ speed: 0, turnRate: 2.5 }, scanOf(building), 0.8)).toBe(false);
  });

  it("also stops for a wall behind the robot when it reverses", () => {
    const building = emptyBuilding();
    addWall(building, 75, 50, 2, 20); // 30 cm behind the robot's centre
    expect(canBrakeAfter({ speed: -0.8, turnRate: 0 }, scanOf(building), -0.8)).toBe(false);
    expect(canBrakeAfter(FULL_SPEED, scanOf(building), 0.8)).toBe(true);
  });

  it("isn't fooled by slipping wheels that report a tiny backward speed", () => {
    const building = emptyBuilding();
    building.robotStart = { x: 8.09, y: 6, heading: 0 }; // the wall is 1 cm from its body
    addWall(building, 83, 50, 2, 20);
    const reflex = new EmergencyStop();
    reflex.check({ speed: 0, turnRate: -1 }, scanOf(building), 0);
    expect(reflex.check({ speed: 0.8, turnRate: 2 }, scanOf(building), -0.005)).toEqual({ speed: 0, turnRate: 2 });
  });

  it("prevents a crash at full speed, whatever the noise and without any map", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const building = emptyBuilding();
      addWall(building, 100, 40, 2, 40);
      const { crashes, truePose } = drive(building, seed, () => FULL_SPEED);
      expect(crashes).toEqual([]);
      expect(truePose.x).toBeGreaterThan(9.5); // it did drive up to the wall
    }
  });

  it("prevents crashes for a robot that drives wildly between pillars", () => {
    const building = emptyBuilding();
    for (let row = 5; row < 115; row += 8) {
      for (let column = 5; column < 155; column += 8) addWall(building, column, row, 1, 1);
    }
    building.robotStart = { x: 8.15, y: 6.55, heading: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const random = createRandom(seed);
      let command = FULL_SPEED;
      const { crashes } = drive(building, seed, (tick) => {
        if (tick % 7 === 0) command = { speed: random() * 0.8, turnRate: random() * 5 - 2.5 };
        return command;
      });
      expect(crashes).toEqual([]);
    }
  });
});
