// All positions are in metres. Like on a screen, x points right and y points
// down, so angles (in radians) turn clockwise.

export interface Point {
  x: number;
  y: number;
}

/** Where something is and which way it faces. */
export interface Pose extends Point {
  heading: number;
}

/** Wraps an angle into the range -PI to PI, so turning always takes the short way. */
export function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

export function distanceBetween(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** How far the robot rolled forward and how much it turned while doing so. */
export interface Motion {
  distance: number;
  turn: number;
}

/** Where you end up after rolling along a smooth curve. */
export function applyMotion(pose: Pose, { distance, turn }: Motion): Pose {
  // The average direction during a small curve is halfway through the turn.
  const direction = pose.heading + turn / 2;
  return {
    x: pose.x + Math.cos(direction) * distance,
    y: pose.y + Math.sin(direction) * distance,
    heading: normalizeAngle(pose.heading + turn),
  };
}

/** Starts at `from` and applies a movement that was measured from there. */
export function addRelative(from: Pose, step: Pose): Pose {
  const cos = Math.cos(from.heading);
  const sin = Math.sin(from.heading);
  return {
    x: from.x + cos * step.x - sin * step.y,
    y: from.y + sin * step.x + cos * step.y,
    heading: normalizeAngle(from.heading + step.heading),
  };
}

/** The opposite: how `to` looks when seen from `from`. */
export function relativeTo(from: Pose, to: Pose): Pose {
  const cos = Math.cos(from.heading);
  const sin = Math.sin(from.heading);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return { x: cos * dx + sin * dy, y: -sin * dx + cos * dy, heading: normalizeAngle(to.heading - from.heading) };
}
