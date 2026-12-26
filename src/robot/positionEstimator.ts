import { applyMotion, type Pose } from "../shared/geometry.ts";
import type { SensorReadings } from "../shared/robotInterface.ts";

/**
 * Answers "where am I?". The rest of the robot only uses this interface, so a
 * smarter estimator can be plugged in later (Stage 3) without other changes.
 */
export interface PositionEstimator {
  update(readings: SensorReadings): Pose;
}

/**
 * Adds up every wheel movement since the start, like walking with your eyes closed
 * and counting steps. Every wheel slip adds a small error that never goes away again.
 */
export class WheelEstimator implements PositionEstimator {
  private pose: Pose;

  constructor(start: Pose) {
    this.pose = { ...start };
  }

  update({ wheels }: SensorReadings): Pose {
    this.pose = applyMotion(this.pose, wheels);
    return this.pose;
  }
}
