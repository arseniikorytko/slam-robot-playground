import { applyMotion, type Motion, type Point, type Pose } from "../shared/geometry.ts";
import type { Random } from "../shared/random.ts";
import { MAX_ACCELERATION, TICK_SECONDS, type DriveCommand, type SensorReadings } from "../shared/robotInterface.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { touchesWall, type Building } from "./building.ts";
import { scanWithLaser } from "./laser.ts";

export interface Crash extends Point {
  time: number;
}

/** The real world: it moves the robot's body, notices crashes and produces sensor readings. */
export class Simulator {
  readonly building: Building;
  readonly crashes: Crash[] = [];
  /** Where the robot really is. The robot itself never sees this. */
  truePose: Pose;
  time = 0;
  distanceDriven = 0;

  private readonly random: Random;
  private speed = 0;
  private lastMotion: Motion = { distance: 0, turn: 0 };
  private isAgainstWall = false;

  constructor(building: Building, random: Random) {
    this.building = building;
    this.random = random;
    this.truePose = { ...building.robotStart };
  }

  readSensors(): SensorReadings {
    return {
      scan: scanWithLaser(this.building, this.truePose, this.random),
      // Stage 1: perfect wheels. Stage 2 will add wheel slip here.
      wheels: { ...this.lastMotion },
    };
  }

  /** Lets one tick of time pass while the robot follows its command. */
  move(command: DriveCommand): void {
    const maxChange = MAX_ACCELERATION * TICK_SECONDS;
    const change = Math.max(-maxChange, Math.min(maxChange, command.speed - this.speed));
    this.speed += change;

    const motion = { distance: this.speed * TICK_SECONDS, turn: command.turnRate * TICK_SECONDS };
    const next = applyMotion(this.truePose, motion);
    const isBlocked = touchesWall(this.building, next.x, next.y, ROBOT_RADIUS);
    if (isBlocked) {
      // The wall holds the robot in place. It can still turn on the spot.
      motion.distance = 0;
      this.speed = 0;
      if (!this.isAgainstWall) this.crashes.push({ time: this.time, x: next.x, y: next.y });
    }
    this.isAgainstWall = isBlocked;

    this.truePose = applyMotion(this.truePose, motion);
    this.lastMotion = motion;
    this.distanceDriven += Math.abs(motion.distance);
    this.time += TICK_SECONDS;
  }
}
