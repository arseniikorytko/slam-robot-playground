import { Robot } from "../robot/robot.ts";
import { createRandom } from "../shared/random.ts";
import type { Building } from "./building.ts";
import { Simulator } from "./simulator.ts";

export const DEFAULT_SEED = 1;

/** One robot exploring one building. The website and headless mode both run this. */
export class Mission {
  readonly simulator: Simulator;
  readonly robot: Robot;

  constructor(building: Building, seed = DEFAULT_SEED) {
    this.simulator = new Simulator(building, createRandom(seed));
    this.robot = new Robot(building.shape, building.robotStart);
  }

  get isFinished(): boolean {
    return this.robot.status === "finished";
  }

  tick(): void {
    const readings = this.simulator.readSensors();
    const command = this.robot.think(readings);
    this.simulator.move(command);
  }
}
