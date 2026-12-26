import { applyMotion, type Pose } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import type { SensorReadings } from "../shared/robotInterface.ts";
import type { Link } from "./poseGraph.ts";

/** A saved moment: where the robot believes it was, and what its laser saw there. */
export interface Breadcrumb {
  pose: Pose;
  scan: LaserScan;
}

/** Answers "where am I?", and maybe later "where was I really?". */
export interface PositionEstimator {
  update(readings: SensorReadings): Pose;
  readonly breadcrumbs: readonly Breadcrumb[];
  /** Pairs of breadcrumbs that show the same place, visited at different times. */
  readonly recognized: readonly Link[];
  /** Goes up whenever old breadcrumbs have moved, so the map must be redrawn. */
  readonly corrections: number;
  /** How far the last correction moved a breadcrumb at most, in metres. */
  readonly correctionSize: number;
  /** How unsure it is about its position, in metres. This is its own guess: it can't know the real error. */
  estimateDoubt(): number;
  /** Old breadcrumbs that it is surer about than `maxDoubt`, in metres. */
  findSurePlaces(maxDoubt: number): Pose[];
}

/**
 * Adds up every wheel movement since the start, like walking with your eyes closed
 * and counting steps. Every wheel slip adds a small error that never goes away again.
 */
export class WheelEstimator implements PositionEstimator {
  readonly breadcrumbs = [];
  readonly recognized = [];
  readonly corrections = 0;
  readonly correctionSize = 0;
  private pose: Pose;

  constructor(start: Pose) {
    this.pose = { ...start };
  }

  update({ wheels }: SensorReadings): Pose {
    this.pose = applyMotion(this.pose, wheels);
    return this.pose;
  }

  /** It never looks around, so it never notices that something is wrong. */
  estimateDoubt(): number {
    return 0;
  }

  findSurePlaces(): Pose[] {
    return [];
  }
}
