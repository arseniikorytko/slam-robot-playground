import { Robot } from "../robot/robot.ts";
import { distanceBetween } from "../shared/geometry.ts";
import type { Building } from "./building.ts";
import { Simulator } from "./simulator.ts";

export const DEFAULT_SEED = 1;
/** Each wheel is typically wrong by half a centimetre per metre. That adds up quickly. */
export const DEFAULT_WHEEL_SLIP = 0.005;

export interface MissionOptions {
  seed?: number;
  wheelSlip?: number;
}

/** One robot exploring one building. The website and headless mode both run this. */
export class Mission {
  readonly simulator: Simulator;
  readonly robot: Robot;
  /** How far the robot is from where it believes it is, in metres. */
  positionError = 0;

  constructor(building: Building, { seed = DEFAULT_SEED, wheelSlip = DEFAULT_WHEEL_SLIP }: MissionOptions = {}) {
    this.simulator = new Simulator(building, seed, wheelSlip);
    this.robot = new Robot(building.shape, building.robotStart);
  }

  get isFinished(): boolean {
    return this.robot.status === "finished";
  }

  tick(): void {
    const readings = this.simulator.readSensors();
    const command = this.robot.think(readings);
    // Compare before moving on, while guess and reality are from the same moment.
    this.positionError = distanceBetween(this.simulator.truePose, this.robot.pose);
    this.simulator.move(command);
  }
}
