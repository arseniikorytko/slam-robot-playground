import { addRelative, distanceBetween, normalizeAngle, relativeTo, type Point, type Pose } from "../shared/geometry.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import type { OccupancyMap } from "./occupancyMap.ts";
import type { Breadcrumb } from "./positionEstimator.ts";

/** One touch says little, so assume that the glass goes on this far to both sides, in metres. */
const PATCH_REACH = 0.1;
/** Two touches this close together are probably on the same pane. The robot doesn't fit in between anyway. */
const SAME_PANE_DISTANCE = 0.6;
/** ... if the glass also faced the same way, in radians. */
const SAME_PANE_ANGLE = 0.3;
/** A touch this close to an older one teaches nothing new, in metres. */
const SAME_SPOT = 0.03;
/** The robot touches the surface. The glass itself lies a little further. */
const INTO_THE_GLASS = 0.05;

/** A place where the robot felt something. The heading points towards the obstacle. */
interface Touch {
  /** The last breadcrumb before the touch. When it is corrected, the touch moves along. */
  crumb: Breadcrumb | undefined;
  /** Compared to that breadcrumb, or in metres on the map if there are no breadcrumbs. */
  place: Pose;
}

/**
 * Remembers what the robot felt but never saw. The laser keeps saying that nothing is
 * there, so this memory is kept apart from the laser's votes.
 */
export class TouchMemory {
  private touches: Touch[] = [];

  /** `direction` is where on its body the robot was touched, compared to its heading. */
  add(robot: Pose, direction: number, crumb: Breadcrumb | undefined): void {
    const heading = normalizeAngle(robot.heading + direction);
    const reach = ROBOT_RADIUS + INTO_THE_GLASS;
    const spot = { x: robot.x + Math.cos(heading) * reach, y: robot.y + Math.sin(heading) * reach, heading };
    if (this.findSpots().some((known) => isSamePane(known, spot) && distanceBetween(known, spot) < SAME_SPOT)) return;
    this.touches.push({ crumb, place: crumb ? relativeTo(crumb.pose, spot) : spot });
  }

  forget(): void {
    this.touches = [];
  }

  drawOn(map: OccupancyMap): void {
    const spots = this.findSpots();
    spots.forEach((spot, i) => {
      map.addGlass(alongGlass(spot, -PATCH_REACH), alongGlass(spot, PATCH_REACH));
      for (const other of spots.slice(0, i)) if (isSamePane(spot, other)) map.addGlass(spot, other);
    });
  }

  /** Where all touches are on the map, now that the breadcrumbs may have moved. */
  private findSpots(): Pose[] {
    return this.touches.map(({ crumb, place }) => (crumb ? addRelative(crumb.pose, place) : place));
  }
}

/** A point to the side of a touch, where a flat pane of glass would continue. */
function alongGlass({ x, y, heading }: Pose, distance: number): Point {
  return { x: x - Math.sin(heading) * distance, y: y + Math.cos(heading) * distance };
}

function isSamePane(a: Pose, b: Pose): boolean {
  if (distanceBetween(a, b) > SAME_PANE_DISTANCE) return false;
  return Math.abs(normalizeAngle(a.heading - b.heading)) < SAME_PANE_ANGLE;
}
