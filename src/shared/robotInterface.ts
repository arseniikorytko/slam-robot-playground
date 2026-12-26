import type { Motion } from "./geometry.ts";
import type { LaserScan } from "./laserScan.ts";

// The only "cable" between the robot's brain and the world:
// sensor readings go in, a drive command comes out.

/** The robot senses, thinks and acts 20 times per simulated second. */
export const TICK_SECONDS = 0.05;

/** The motors can't change speed faster than this (metres per second, per second). */
export const MAX_ACCELERATION = 2;

export interface SensorReadings {
  scan: LaserScan;
  /** What the wheels say about the movement since the last reading. */
  wheels: Motion;
  /**
   * The bumper around the robot's body: in which direction something is pressing against it,
   * in radians compared to the robot's heading. It can't tell what it is. Null: nothing.
   */
  bump: number | null;
}

export interface DriveCommand {
  /** Metres per second. */
  speed: number;
  /** Radians per second. */
  turnRate: number;
}
