import { normalizeAngle, relativeTo, type Pose } from "../shared/geometry.ts";
import { addMatrices, diagonal, invert, multiply, type Matrix3, type Vector3 } from "./matrix3.ts";

/** A rubber band between two breadcrumbs: how `to` should look, seen from `from`. */
export interface Link {
  from: number;
  to: number;
  step: Pose;
  certainty: Matrix3;
}

const MAX_ROUNDS = 10;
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

/** How a link changes when its two breadcrumbs move. Turning `from` also swings `to` around it. */
interface Pull {
  link: Link;
  cos: number;
  sin: number;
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
  const pulls = links.map((link): Pull => {
    const from = poses[link.from];
    const cos = Math.cos(from.heading);
    const sin = Math.sin(from.heading);
    const dx = poses[link.to].x - from.x;
    const dy = poses[link.to].y - from.y;
    return { link, cos, sin, swingX: -sin * dx + cos * dy, swingY: -cos * dx - sin * dy };
  });

  const remaining = new Float64Array(size);
  for (const pull of pulls) {
    const force = multiply(pull.link.certainty, stretchOf(pull.link, poses));
    addForce(remaining, pull, [-force[0], -force[1], -force[2]]);
  }
  holdFirst(remaining);

  const shortcuts = invertOwnBlocks(poses.length, pulls);
  const moves = new Float64Array(size);
  let improved = applyShortcuts(shortcuts, remaining);
  let direction = improved.slice();
  let progress = dot(remaining, improved);
  const target = progress * 1e-10;

  for (let i = 0; i < size * 2 && progress > target; i++) {
    const effect = new Float64Array(size);
    for (const pull of pulls) addForce(effect, pull, multiply(pull.link.certainty, changeOf(pull, direction)));
    holdFirst(effect);

    const amount = progress / dot(direction, effect);
    for (let k = 0; k < size; k++) {
      moves[k] += amount * direction[k];
      remaining[k] -= amount * effect[k];
    }
    improved = applyShortcuts(shortcuts, remaining);
    const nextProgress = dot(remaining, improved);
    const keep = nextProgress / progress;
    for (let k = 0; k < size; k++) direction[k] = improved[k] + keep * direction[k];
    progress = nextProgress;
  }
  return moves;
}

/** How the stretch of a link changes when all breadcrumbs make these moves. */
function changeOf({ link, cos, sin, swingX, swingY }: Pull, moves: Float64Array): Vector3 {
  const a = link.from * 3;
  const b = link.to * 3;
  const dx = moves[b] - moves[a];
  const dy = moves[b + 1] - moves[a + 1];
  return [
    cos * dx + sin * dy + swingX * moves[a + 2],
    -sin * dx + cos * dy + swingY * moves[a + 2],
    moves[b + 2] - moves[a + 2],
  ];
}

/** The reverse: how a force on the link pushes its two breadcrumbs. */
function addForce(forces: Float64Array, { link, cos, sin, swingX, swingY }: Pull, [x, y, turn]: Vector3): void {
  const a = link.from * 3;
  const b = link.to * 3;
  const worldX = cos * x - sin * y;
  const worldY = sin * x + cos * y;
  forces[a] -= worldX;
  forces[a + 1] -= worldY;
  forces[a + 2] += swingX * x + swingY * y - turn;
  forces[b] += worldX;
  forces[b + 1] += worldY;
  forces[b + 2] += turn;
}

/** Solves each breadcrumb as if it were alone. A rough answer that speeds up the search a lot. */
function invertOwnBlocks(count: number, pulls: Pull[]): Matrix3[] {
  const blocks = Array.from({ length: count }, () => diagonal(1e-6, 1e-6, 1e-6));
  for (const pull of pulls) {
    for (const node of [pull.link.from, pull.link.to]) {
      const block = diagonal(0, 0, 0);
      for (let column = 0; column < 3; column++) {
        const move = new Float64Array(6);
        const small = { ...pull, link: { ...pull.link, from: 0, to: 1 } };
        const offset = node === pull.link.from ? 0 : 3;
        move[offset + column] = 1;
        const force = new Float64Array(6);
        addForce(force, small, multiply(pull.link.certainty, changeOf(small, move)));
        for (let row = 0; row < 3; row++) block[row * 3 + column] = force[offset + row];
      }
      blocks[node] = addMatrices(blocks[node], block);
    }
  }
  return blocks.map(invert);
}

function applyShortcuts(blocks: Matrix3[], values: Float64Array): Float64Array {
  const result = new Float64Array(values.length);
  blocks.forEach((block, i) => {
    result.set(multiply(block, [values[i * 3], values[i * 3 + 1], values[i * 3 + 2]]), i * 3);
  });
  return result;
}

function holdFirst(values: Float64Array): void {
  values.fill(0, 0, 3);
}

function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}
