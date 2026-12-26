import { describe, expect, it } from "vitest";
import { WheelEstimator } from "../src/robot/positionEstimator.ts";
import { Robot, type RobotStatus } from "../src/robot/robot.ts";
import type { Pose } from "../src/shared/geometry.ts";
import type { Building } from "../src/sim/building.ts";
import { Simulator } from "../src/sim/simulator.ts";
import { addWall, emptyBuilding } from "./helpers.ts";

const START: Pose = { x: 5, y: 6, heading: 0 };

/** A long room, with a closed-off part on the right. */
function longRoom(): Building {
  const building = emptyBuilding();
  building.robotStart = START;
  addWall(building, 40, 48, 80, 2);
  addWall(building, 40, 70, 80, 2);
  addWall(building, 40, 48, 2, 24);
  addWall(building, 118, 48, 2, 24);
  addWall(building, 108, 48, 2, 24);
  return building;
}

/** Always knows its position, but says that it is as unsure as the test wants. */
class DoubtingEstimator extends WheelEstimator {
  readonly surePlaces: Pose[];
  readonly doubtAt: (pose: Pose) => number;
  private lastPose = START;

  constructor(surePlaces: Pose[], doubtAt: (pose: Pose) => number) {
    super(START);
    this.surePlaces = surePlaces;
    this.doubtAt = doubtAt;
  }

  override update(...readings: Parameters<WheelEstimator["update"]>): Pose {
    this.lastPose = super.update(...readings);
    return this.lastPose;
  }

  override estimateDoubt(): number {
    return this.doubtAt(this.lastPose);
  }

  override findSurePlaces(): Pose[] {
    return this.surePlaces;
  }
}

/** Runs until the robot finishes. Counts how often it started to check its map. */
function run(estimator: DoubtingEstimator) {
  const building = longRoom();
  const simulator = new Simulator(building, 1, 0);
  const robot = new Robot(building.shape, START, estimator);
  let checkLaps = 0;
  let before: RobotStatus = robot.status;
  while (robot.status !== "finished" && simulator.time < 300) {
    simulator.move(robot.think(simulator.readSensors()));
    if (robot.status === "checking its map" && before !== robot.status) checkLaps++;
    before = robot.status;
  }
  return { status: robot.status, checkLaps, distanceToStart: Math.abs(robot.pose.x - START.x), crashes: simulator.crashes };
}

const isFarFromStart = ({ x }: Pose) => x > START.x + 1;

describe("check lap", () => {
  it("does not happen when the robot is sure where it is", () => {
    const { status, checkLaps, distanceToStart } = run(new DoubtingEstimator([START], () => 0.01));
    expect(status).toBe("finished");
    expect(checkLaps).toBe(0);
    expect(distanceToStart).toBeGreaterThan(1);
  });

  it("goes back to a place it knows until it is sure again", () => {
    const { status, checkLaps, distanceToStart, crashes } = run(
      new DoubtingEstimator([START], (pose) => (isFarFromStart(pose) ? 0.2 : 0.01)),
    );
    expect(status).toBe("finished");
    expect(checkLaps).toBe(1);
    expect(distanceToStart).toBeLessThanOrEqual(1);
    expect(crashes).toEqual([]);
  });

  it("finishes when going back doesn't help", () => {
    const { status, checkLaps } = run(new DoubtingEstimator([START], () => 0.2));
    expect(status).toBe("finished");
    expect(checkLaps).toBe(1);
  });

  it("finishes when the old place can't be reached, or when there is none", () => {
    const behindWall = { x: 11.4, y: 6, heading: 0 };
    for (const places of [[behindWall], []]) {
      const { status, checkLaps } = run(new DoubtingEstimator(places, () => 0.2));
      expect(status).toBe("finished");
      expect(checkLaps).toBe(0);
    }
  });
});
