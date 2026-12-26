import { WheelEstimator } from "../robot/positionEstimator.ts";
import { Robot } from "../robot/robot.ts";
import { SelfCorrectingEstimator } from "../robot/selfCorrectingEstimator.ts";
import { distanceBetween } from "../shared/geometry.ts";
import type { Building } from "./building.ts";
import type { MissionResult } from "./difficulty.ts";
import { scoreMap } from "./scoring.ts";
import { Simulator } from "./simulator.ts";

export const DEFAULT_SEED = 1;
/** Each wheel is typically wrong by half a centimetre per metre. That adds up quickly. */
export const DEFAULT_WHEEL_SLIP = 0.005;

export interface MissionOptions {
  seed?: number;
  wheelSlip?: number;
  /** Off: the robot only counts its wheel turns, so its map bends. */
  selfCorrection?: boolean;
}

/** One robot exploring one building. The website and headless mode both run this. */
export class Mission {
  readonly simulator: Simulator;
  readonly robot: Robot;
  /** How far the robot is from where it believes it is, in metres. */
  positionError = 0;

  constructor(building: Building, options: MissionOptions = {}) {
    const { seed = DEFAULT_SEED, wheelSlip = DEFAULT_WHEEL_SLIP, selfCorrection = true } = options;
    const start = building.robotStart;
    this.simulator = new Simulator(building, seed, wheelSlip);
    this.robot = new Robot(building.shape, start, selfCorrection ? new SelfCorrectingEstimator(start) : new WheelEstimator(start));
  }

  get isFinished(): boolean {
    return this.robot.status === "finished";
  }

  /** The robot's work so far, compared to the real building. Looks at every cell, so don't call it every tick. */
  get result(): MissionResult {
    const { building, truePose, crashes, bumps, time } = this.simulator;
    const score = scoreMap(building, this.robot.map, truePose);
    return { ...score, isFinished: this.isFinished, crashes: crashes.length, bumps: bumps.length, time };
  }

  tick(): void {
    const readings = this.simulator.readSensors();
    const command = this.robot.think(readings);
    // Compare before moving on, while guess and reality are from the same moment.
    this.positionError = distanceBetween(this.simulator.truePose, this.robot.pose);
    this.simulator.move(command);
  }
}
