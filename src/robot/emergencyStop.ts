import type { LaserScan } from "../shared/laserScan.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { MAX_ACCELERATION, TICK_SECONDS, type DriveCommand } from "../shared/robotInterface.ts";

/** Always keep at least this much space in front, in metres. */
const SAFE_GAP = 0.03;
/** Treat the body as slightly wider than it is, because the laser isn't perfect. */
const SIDE_MARGIN = 0.01;

/**
 * The robot's reflex, like pulling your hand from a hot stove. It looks only at
 * the live laser, never at the map, so it works even when the map is wrong.
 */
export function mustEmergencyStop(command: DriveCommand, scan: LaserScan, currentSpeed: number): boolean {
  if (command.speed <= 0) return false;
  // Before the brakes can act, the robot may speed up for one more tick.
  const topSpeed = currentSpeed + MAX_ACCELERATION * TICK_SECONDS;
  const reactionDistance = topSpeed * TICK_SECONDS;
  const brakingDistance = topSpeed ** 2 / (2 * MAX_ACCELERATION);
  return freeDistanceAhead(scan) < reactionDistance + brakingDistance + SAFE_GAP;
}

/** How far the robot can roll straight ahead before its round body touches something. */
export function freeDistanceAhead(scan: LaserScan): number {
  const radius = ROBOT_RADIUS + SIDE_MARGIN;
  let shortest = scan.maxRange;
  for (const beam of scan.beams) {
    if (!beam.hit) continue;
    const ahead = Math.cos(beam.angle) * beam.distance;
    const sideways = Math.sin(beam.angle) * beam.distance;
    if (ahead <= 0 || Math.abs(sideways) >= radius) continue; // it will pass by
    const frontOfBody = Math.sqrt(radius ** 2 - sideways ** 2);
    shortest = Math.min(shortest, ahead - frontOfBody);
  }
  return shortest;
}
