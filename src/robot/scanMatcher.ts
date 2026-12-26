import { normalizeAngle, relativeTo, type Pose } from "../shared/geometry.ts";
import { addMatrices, diagonal, invert, multiply, type Matrix3, type Vector3 } from "./matrix3.ts";
import type { ScanOutline } from "./scanOutline.ts";

// Lays one laser scan over another, like two pieces of tracing paper, and finds
// the position where the walls line up. That tells how the robot moved in between.

export interface Match {
  /** Where the second scan was taken, seen from the first. */
  step: Pose;
  /**
   * How sure we are, separately for each direction. In a long corridor the walls
   * say nothing about how far along we are, and this matrix knows that.
   */
  certainty: Matrix3;
}

/** How far the first guess may be off, in metres and radians. */
export interface SearchArea {
  distance: number;
  angle: number;
}

/** What we already know from the wheels: a step, and how sure we are about it. */
export interface Expectation {
  step: Pose;
  certainty: Matrix3;
}

const SEARCH_STEP = 0.12;
const SEARCH_ANGLE_STEP = 0.06;
const GUESSES_TO_REFINE = 3;
/** Pairs of points further apart than this don't belong together. It gets stricter while refining. */
const PAIR_DISTANCES = [0.3, 0.2, 0.12, 0.08, 0.06, 0.05, 0.05, 0.05];
/** Typical distance between two scans of the same wall. Generous, so we never feel too sure. */
const POINT_ERROR = 0.03;
/** At least this many beams must agree, and this share of all beams that can be compared. */
const MIN_AGREEING_BEAMS = 45;
const MIN_AGREEMENT = 0.85;

/** Finds how the robot moved between two scans, or null if they don't clearly fit together. */
export function matchScans(
  first: ScanOutline,
  second: ScanOutline,
  guess: Pose,
  area: SearchArea,
  expectation: Expectation | null = null,
): Match | null {
  let best: Match | null = null;
  let bestAgreement = MIN_AGREEMENT;
  for (const start of findPromisingGuesses(first, second, guess, area)) {
    const match = refine(first, second, start, expectation);
    if (!match) continue;
    const there = compareScans(first, second, match.step, 0.06, 1);
    const back = compareScans(second, first, relativeTo(match.step, { x: 0, y: 0, heading: 0 }), 0.06, 1);
    if (Math.min(there.agreeing, back.agreeing) < MIN_AGREEING_BEAMS) continue;
    const agreement = Math.min(shareOf(there), shareOf(back));
    if (agreement > bestAgreement) {
      best = match;
      bestAgreement = agreement;
    }
  }
  return best;
}

interface Comparison {
  agreeing: number;
  conflicting: number;
}

const shareOf = ({ agreeing, conflicting }: Comparison) => agreeing / (agreeing + conflicting || 1);

/**
 * Could both scans come from the same building? For every wall spot in the second scan
 * we check what the first scan saw in that direction: the same wall (agreeing), or
 * open space where the wall should be (conflicting). Hidden spots don't count.
 */
export function compareScans(
  first: ScanOutline,
  second: ScanOutline,
  step: Pose,
  tolerance: number,
  everyNthBeam: number,
): Comparison {
  const cos = Math.cos(step.heading);
  const sin = Math.sin(step.heading);
  const result = { agreeing: 0, conflicting: 0 };
  const count = first.points.length;

  for (let i = 0; i < second.points.length; i += everyNthBeam) {
    const point = second.points[i];
    if (!point) continue;
    const x = step.x + cos * point.x - sin * point.y;
    const y = step.y + sin * point.x + cos * point.y;
    const distance = Math.hypot(x, y);
    const beam = first.beamTowards(Math.atan2(y, x));

    let isSeen = false;
    let shortest = Infinity;
    for (let offset = -1; offset <= 1; offset++) {
      const neighbour = (beam + offset + count) % count;
      const measured = first.distances[neighbour];
      shortest = Math.min(shortest, measured);
      if (first.points[neighbour] && Math.abs(measured - distance) < tolerance) isSeen = true;
    }
    if (isSeen) result.agreeing++;
    else if (distance < shortest - tolerance) result.conflicting++;
  }
  return result;
}

/** Tries many positions around the first guess with a quick, rough comparison. */
function findPromisingGuesses(first: ScanOutline, second: ScanOutline, guess: Pose, area: SearchArea): Pose[] {
  const steps = Math.ceil(area.distance / SEARCH_STEP);
  const angleSteps = Math.ceil(area.angle / SEARCH_ANGLE_STEP);
  if (steps === 0 && angleSteps === 0) return [guess];

  const options: { step: Pose; score: number }[] = [];
  for (let a = -angleSteps; a <= angleSteps; a++) {
    for (let i = -steps; i <= steps; i++) {
      for (let j = -steps; j <= steps; j++) {
        const step = {
          x: guess.x + i * SEARCH_STEP,
          y: guess.y + j * SEARCH_STEP,
          heading: guess.heading + a * SEARCH_ANGLE_STEP,
        };
        const { agreeing, conflicting } = compareScans(first, second, step, 0.12, 4);
        options.push({ step, score: agreeing - conflicting });
      }
    }
  }
  options.sort((a, b) => b.score - a.score);
  return options.slice(0, GUESSES_TO_REFINE).map(({ step }) => step);
}

/**
 * Improves a guess step by step: pair every wall spot with the closest wall in the
 * other scan, move so that all pairs get closer, and repeat. (This is known as ICP.)
 */
function refine(first: ScanOutline, second: ScanOutline, start: Pose, expectation: Expectation | null): Match | null {
  let step = start;
  let certainty = diagonal(0, 0, 0);

  for (const maxDistance of PAIR_DISTANCES) {
    const cos = Math.cos(step.heading);
    const sin = Math.sin(step.heading);
    // The sums of a least squares fit: `certainty` times the best move equals `pull`.
    const sums = diagonal(0, 0, 0);
    const pull: Vector3 = [0, 0, 0];

    for (const point of second.points) {
      if (!point) continue;
      const x = cos * point.x - sin * point.y;
      const y = sin * point.x + cos * point.y;
      const wall = closestWall(first, x + step.x, y + step.y, maxDistance);
      if (!wall?.normal) continue;

      // Only the distance to the wall counts, so points may slide along it.
      const { x: nx, y: ny } = wall.normal;
      const gap = nx * (x + step.x - wall.x) + ny * (y + step.y - wall.y);
      const effect: Vector3 = [nx, ny, -nx * y + ny * x];
      for (let row = 0; row < 3; row++) {
        pull[row] -= (effect[row] * gap) / POINT_ERROR ** 2;
        for (let column = 0; column < 3; column++) {
          sums[row * 3 + column] += (effect[row] * effect[column]) / POINT_ERROR ** 2;
        }
      }
    }

    certainty = sums;
    let total = addMatrices(sums, diagonal(1, 1, 1)); // the small extra keeps the sums solvable
    if (expectation) {
      const wanted = multiply(expectation.certainty, [
        expectation.step.x - step.x,
        expectation.step.y - step.y,
        normalizeAngle(expectation.step.heading - step.heading),
      ]);
      for (let row = 0; row < 3; row++) pull[row] += wanted[row];
      total = addMatrices(total, expectation.certainty);
      certainty = addMatrices(sums, expectation.certainty);
    }
    const [dx, dy, turn] = multiply(invert(total), pull);
    step = { x: step.x + dx, y: step.y + dy, heading: normalizeAngle(step.heading + turn) };
  }
  return Number.isFinite(step.x + step.y + step.heading) ? { step, certainty } : null;
}

function closestWall(scan: ScanOutline, x: number, y: number, maxDistance: number) {
  const beam = scan.beamTowards(Math.atan2(y, x));
  // The closer the wall, the more beams fit within the same distance.
  const reach = Math.min(20, 1 + Math.ceil((maxDistance / Math.max(0.2, Math.hypot(x, y))) * (scan.points.length / 6.28)));
  let closest = null;
  let shortest = maxDistance;
  for (let offset = -reach; offset <= reach; offset++) {
    const point = scan.pointAt(beam + offset);
    if (!point) continue;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < shortest) {
      closest = point;
      shortest = distance;
    }
  }
  return closest;
}
