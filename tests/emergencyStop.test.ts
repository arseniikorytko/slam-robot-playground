import { describe, expect, it } from "vitest";
import { freeDistanceAhead, mustEmergencyStop } from "../src/robot/emergencyStop.ts";
import { createRandom } from "../src/shared/random.ts";
import { scanWithLaser } from "../src/sim/laser.ts";
import { Simulator } from "../src/sim/simulator.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const FULL_SPEED = { speed: 0.8, turnRate: 0 };
const scanOf = (building: ReturnType<typeof emptyBuilding>) =>
  scanWithLaser(building, building.robotStart, createRandom(1));

describe("emergency stop", () => {
  it("stops for a wall straight ahead", () => {
    const building = emptyBuilding();
    addWall(building, 83, 50, 2, 20); // 30 cm from the robot's centre, 10 cm from its body
    expect(freeDistanceAhead(scanOf(building))).toBeCloseTo(0.1, 1);
    expect(mustEmergencyStop(FULL_SPEED, scanOf(building), 0.8)).toBe(true);
  });

  it("ignores walls far ahead, beside and behind", () => {
    const building = emptyBuilding();
    addWall(building, 110, 50, 2, 20); // 3 m ahead
    addWall(building, 70, 56, 20, 1); // beside, 10 cm from the body
    addWall(building, 76, 50, 1, 20); // behind
    expect(mustEmergencyStop(FULL_SPEED, scanOf(building), 0.8)).toBe(false);
  });

  it("never blocks turning on the spot", () => {
    const building = emptyBuilding();
    addWall(building, 83, 50, 2, 20);
    expect(mustEmergencyStop({ speed: 0, turnRate: 1 }, scanOf(building), 0)).toBe(false);
  });

  it("prevents a crash at full speed, whatever the noise and without any map", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const building = emptyBuilding();
      addWall(building, 100, 40, 2, 40);
      const simulator = new Simulator(building, createRandom(seed));
      let speed = 0;
      for (let tick = 0; tick < 200; tick++) {
        const { scan, wheels } = simulator.readSensors();
        speed = wheels.distance / 0.05;
        simulator.move(mustEmergencyStop(FULL_SPEED, scan, speed) ? { speed: 0, turnRate: 0 } : FULL_SPEED);
      }
      expect(simulator.crashes).toEqual([]);
      expect(simulator.truePose.x).toBeGreaterThan(9.5); // it did drive up to the wall
    }
  });
});
