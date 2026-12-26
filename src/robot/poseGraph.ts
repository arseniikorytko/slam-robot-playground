import { normalizeAngle, relativeTo, type Pose } from "../shared/geometry.ts";
import { diagonal, invert, multiply, type Matrix3, type Vector3 } from "./matrix3.ts";

/** A rubber band between two breadcrumbs: how `to` should look, seen from `from`. */
export interface Link {
  from: number;
  to: number;
  step: Pose;
  certainty: Matrix3;
}

const MAX_ROUNDS = 5;
/** Each round only needs a rough answer, because the next round starts from there. */
const PRECISION = 1e-4;
/** Stop when no breadcrumb moves more than this, in metres or radians. */
const GOOD_ENOUGH = 0.0005;

/**
 * Moves all breadcrumbs until the rubber bands between them are as relaxed as
 * possible. The first breadcrumb stays where it is. (Pose graph optimization.)
 */
export function relaxLinks(poses: Pose[], links: Link[]): Pose[] {
  let current = poses.map((pose) => ({ ...pose }));
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const moves = solveMoves(current, links);
    let largest = 0;
    current = current.map((pose, i) => {
      const [dx, dy, turn] = [moves[i * 3], moves[i * 3 + 1], moves[i * 3 + 2]];
      largest = Math.max(largest, Math.abs(dx), Math.abs(dy), Math.abs(turn));
      return { x: pose.x + dx, y: pose.y + dy, heading: normalizeAngle(pose.heading + turn) };
    });
    if (largest < GOOD_ENOUGH) break;
  }
  return current;
}

/** How far a rubber band is stretched, in x, y and heading. */
export function stretchOf({ from, to, step }: Link, poses: Pose[]): Vector3 {
  const actual = relativeTo(poses[from], poses[to]);
  return [actual.x - step.x, actual.y - step.y, normalizeAngle(actual.heading - step.heading)];
}

/** One link, prepared for the solver. */
interface Pull {
  /** Where the moves of its two breadcrumbs begin in the list of all moves. */
  from: number;
  to: number;
  certainty: Matrix3;
  cos: number;
  sin: number;
  /** Turning `from` also swings `to` around it, by this much. */
  swingX: number;
  swingY: number;
}

/**
 * One round: which small moves would relax the bands best? This is a large system of
 * equations, but each breadcrumb only touches a few others. The conjugate gradient
 * method uses that: it never writes the whole system down, only follows the links.
 */
function solveMoves(poses: Pose[], links: Link[]): Float64Array {
  const size = poses.length * 3;
  const pulls = links.map((link) => preparePull(link, poses));

  const remaining = new Float64Array(size);
  pulls.forEach((pull, i) => {
    const force = multiply(pull.certainty, stretchOf(links[i], poses));
    addForce(remaining, pull, -force[0], -force[1], -force[2]);
  });
  holdFirst(remaining);

  const shortcuts = invertOwnBlocks(poses.length, pulls);
  const moves = new Float64Array(size);
  const improved = new Float64Array(size);
  const effect = new Float64Array(size);
  applyShortcuts(shortcuts, remaining, improved);
  const direction = improved.slice();
  let progress = dot(remaining, improved);
  const target = progress * PRECISION;

  for (let i = 0; i < size && progress > target; i++) {
    effect.fill(0);
    for (const pull of pulls) addEffect(effect, pull, direction);
    holdFirst(effect);

    const amount = progress / dot(direction, effect);
    for (let k = 0; k < size; k++) {
      moves[k] += amount * direction[k];
      remaining[k] -= amount * effect[k];
    }
    applyShortcuts(shortcuts, remaining, improved);
    const nextProgress = dot(remaining, improved);
    const keep = nextProgress / progress;
    for (let k = 0; k < size; k++) direction[k] = improved[k] + keep * direction[k];
    progress = nextProgress;
  }
  return moves;
}

function preparePull(link: Link, poses: Pose[]): Pull {
  const from = poses[link.from];
  const cos = Math.cos(from.heading);
  const sin = Math.sin(from.heading);
  const dx = poses[link.to].x - from.x;
  const dy = poses[link.to].y - from.y;
  return {
    from: link.from * 3,
    to: link.to * 3,
    certainty: link.certainty,
    cos,
    sin,
    swingX: -sin * dx + cos * dy,
    swingY: -cos * dx - sin * dy,
  };
}

/**
 * If all breadcrumbs made these moves, how hard would this link push back?
 * This runs thousands of times per correction, so it avoids creating any lists.
 */
function addEffect(forces: Float64Array, pull: Pull, moves: Float64Array): void {
  const { from, to, certainty: c, cos, sin, swingX, swingY } = pull;
  const dx = moves[to] - moves[from];
  const dy = moves[to + 1] - moves[from + 1];
  // How much the stretch of the link changes...
  const x = cos * dx + sin * dy + swingX * moves[from + 2];
  const y = -sin * dx + cos * dy + swingY * moves[from + 2];
  const turn = moves[to + 2] - moves[from + 2];
  // ...and the force that belongs to it.
  addForce(
    forces,
    pull,
    c[0] * x + c[1] * y + c[2] * turn,
    c[3] * x + c[4] * y + c[5] * turn,
    c[6] * x + c[7] * y + c[8] * turn,
  );
}

/** A force on the link pushes both of its breadcrumbs, in opposite directions. */
function addForce(forces: Float64Array, pull: Pull, x: number, y: number, turn: number): void {
  const { from, to, cos, sin, swingX, swingY } = pull;
  const worldX = cos * x - sin * y;
  const worldY = sin * x + cos * y;
  forces[from] -= worldX;
  forces[from + 1] -= worldY;
  forces[from + 2] += swingX * x + swingY * y - turn;
  forces[to] += worldX;
  forces[to + 1] += worldY;
  forces[to + 2] += turn;
}

/** Solves each breadcrumb as if it were alone. A rough answer that speeds up the search a lot. */
function invertOwnBlocks(count: number, pulls: Pull[]): Matrix3[] {
  const blocks = Array.from({ length: count }, () => diagonal(1e-6, 1e-6, 1e-6));
  for (const pull of pulls) {
    const alone = { ...pull, from: 0, to: 3 };
    // Move one breadcrumb of the link a little in each direction, and see how the link pushes back.
    for (let moved = 0; moved < 6; moved++) {
      const isFrom = moved < 3;
      const force = new Float64Array(6);
      const move = new Float64Array(6);
      move[moved] = 1;
      addEffect(force, alone, move);
      const block = blocks[(isFrom ? pull.from : pull.to) / 3];
      for (let row = 0; row < 3; row++) block[row * 3 + (moved % 3)] += force[(isFrom ? 0 : 3) + row];
    }
  }
  return blocks.map(invert);
}

function applyShortcuts(blocks: Matrix3[], values: Float64Array, result: Float64Array): void {
  for (let i = 0; i < blocks.length; i++) {
    const m = blocks[i];
    const x = values[i * 3];
    const y = values[i * 3 + 1];
    const turn = values[i * 3 + 2];
    result[i * 3] = m[0] * x + m[1] * y + m[2] * turn;
    result[i * 3 + 1] = m[3] * x + m[4] * y + m[5] * turn;
    result[i * 3 + 2] = m[6] * x + m[7] * y + m[8] * turn;
  }
}

function holdFirst(values: Float64Array): void {
  values.fill(0, 0, 3);
}

function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
