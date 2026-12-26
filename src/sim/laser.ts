import type { Pose } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import { randomError, type Random } from "../shared/random.ts";
import { walkRay } from "../shared/raycast.ts";
import { WALL, type Building } from "./building.ts";

export interface LaserSettings {
  beamCount: number;
  maxRange: number;
  /** Real lasers are never perfect. This is the typical error, in metres. */
  noise: number;
}

export const LASER: LaserSettings = { beamCount: 360, maxRange: 4, noise: 0.01 };

/** Sends out beams in a full circle and measures how far each one travels. */
export function scanWithLaser(building: Building, pose: Pose, random: Random, settings = LASER): LaserScan {
  const { beamCount, maxRange, noise } = settings;
  const beams = Array.from({ length: beamCount }, (_, i) => {
    const angle = (i / beamCount) * 2 * Math.PI;
    const trueDistance = distanceToWall(building, pose, pose.heading + angle, maxRange);
    if (trueDistance === null) return { angle, distance: maxRange, hit: false };

    const measured = trueDistance + randomError(random, noise);
    return { angle, distance: Math.min(Math.max(measured, 0), maxRange), hit: true };
  });
  return { maxRange, beams };
}

function distanceToWall(building: Building, from: Pose, angle: number, maxRange: number): number | null {
  let wallDistance: number | null = null;
  walkRay(building.shape, from.x, from.y, angle, maxRange, (index, distance) => {
    if (building.walls[index] !== WALL) return false;
    wallDistance = distance;
    return true;
  });
  return wallDistance;
}
