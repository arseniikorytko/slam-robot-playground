import { applyMotion, type Point, type Pose } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { MAX_ACCELERATION, TICK_SECONDS, type DriveCommand } from "../shared/robotInterface.ts";

/**
 * Treat the body as slightly larger than it is, because the laser isn't perfect.
 * Measured with 200 wild drives between pillars: 1 cm gave 0 crashes, 0.5 cm gave 25.
 */
const SAFE_DISTANCE = ROBOT_RADIUS + 0.01;
/** Slipping wheels report a tiny backward speed while turning on the spot. Real reversing is faster than this. */
const REVERSING_SPEED = 0.05;
const MAX_SPEED_CHANGE = MAX_ACCELERATION * TICK_SECONDS;

/**
 * The robot's reflex, like pulling your hand from a hot stove. It looks only at
 * the live laser, never at the map, so it works even when the map is wrong.
 *
 * A command is allowed only if the robot could still brake afterwards without
 * touching anything. If not, it brakes along the last curve that was safe.
 */
export class EmergencyStop {
  isActive = false;
  private lastSafeTurnRate = 0;

  check(command: DriveCommand, scan: LaserScan, currentSpeed: number): DriveCommand {
    this.isActive = !canBrakeAfter(command, scan, currentSpeed);
    if (!this.isActive) {
      this.lastSafeTurnRate = command.turnRate;
      return command;
    }
    // Once it stands still, turning is always safe, because the robot is round.
    const isRolling = currentSpeed > 0.001 || currentSpeed < -REVERSING_SPEED;
    return { speed: 0, turnRate: isRolling ? this.lastSafeTurnRate : command.turnRate };
  }
}

/** Imagines following the command for one tick and then braking. Does the body stay clear? */
export function canBrakeAfter(command: DriveCommand, scan: LaserScan, currentSpeed: number): boolean {
  const obstacles = scan.beams
    .filter((beam) => beam.hit)
    .map(({ angle, distance }) => ({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, distance }));

  let pose: Pose = { x: 0, y: 0, heading: 0 };
  let speed = changeSpeed(currentSpeed, command.speed);
  while (speed !== 0) {
    pose = applyMotion(pose, { distance: speed * TICK_SECONDS, turn: command.turnRate * TICK_SECONDS });
    if (obstacles.some((obstacle) => isTooClose(pose, obstacle))) return false;
    speed = changeSpeed(speed, 0);
  }
  return true;
}

/** Moving away from a wall is always fine, even when the robot is already very close to it. */
function isTooClose(robot: Point, obstacle: Point & { distance: number }): boolean {
  const distance = Math.hypot(obstacle.x - robot.x, obstacle.y - robot.y);
  return distance < SAFE_DISTANCE && distance < obstacle.distance;
}

function changeSpeed(from: number, to: number): number {
  return from + Math.max(-MAX_SPEED_CHANGE, Math.min(MAX_SPEED_CHANGE, to - from));
}
