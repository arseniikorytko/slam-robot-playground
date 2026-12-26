import { distanceBetween, normalizeAngle, type Point, type Pose } from "../shared/geometry.ts";
import { cellCenter } from "../shared/grid.ts";
import { walkRay } from "../shared/raycast.ts";
import type { DriveCommand } from "../shared/robotInterface.ts";
import type { DriveSpace } from "./driveSpace.ts";
import type { Path } from "./pathPlanner.ts";

const MAX_SPEED = 0.8;
const MAX_TURN_RATE = 2.5;
/** Aim at a point this far along the path, like looking ahead when riding a bike. */
const LOOK_AHEAD = 0.6;
/** If the target is further to the side than this, turn on the spot first. */
const TURN_ON_THE_SPOT_ANGLE = 0.6;

/** Turns a path into wheel movements. */
export function followPath(path: Path, pose: Pose, space: DriveSpace): DriveCommand {
  const target = pickTarget(path, pose, space);
  const angleToTarget = normalizeAngle(Math.atan2(target.y - pose.y, target.x - pose.x) - pose.heading);
  const turnRate = Math.max(-MAX_TURN_RATE, Math.min(MAX_TURN_RATE, angleToTarget * 5));
  if (Math.abs(angleToTarget) > TURN_ON_THE_SPOT_ANGLE) return { speed: 0, turnRate };

  const goal = cellCenter(space.shape, path[path.length - 1]);
  const speedForGoal = 0.02 + 2 * distanceBetween(pose, goal); // arrive gently
  const speedForTurn = MAX_SPEED * (1 - Math.abs(angleToTarget) / TURN_ON_THE_SPOT_ANGLE);
  return { speed: Math.min(speedForTurn, speedForGoal), turnRate };
}

/** The furthest point on the path that is close by and can be reached in a straight line. */
function pickTarget(path: Path, pose: Pose, space: DriveSpace): Point {
  let target = cellCenter(space.shape, path[Math.min(1, path.length - 1)]);
  for (const index of path.slice(2)) {
    const point = cellCenter(space.shape, index);
    if (distanceBetween(pose, point) > LOOK_AHEAD || !isStraightLineDrivable(pose, point, space)) break;
    target = point;
  }
  return target;
}

function isStraightLineDrivable(from: Point, to: Point, space: DriveSpace): boolean {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  let isDrivable = true;
  walkRay(space.shape, from.x, from.y, angle, distanceBetween(from, to), (index) => {
    isDrivable = space.isDrivable(index);
    return !isDrivable;
  });
  return isDrivable;
}
