import type { Pose } from "../shared/geometry.ts";
import { cellAt, cellCount, cellIndex, isInside, type GridShape } from "../shared/grid.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import { walkRay } from "../shared/raycast.ts";

export type CellState = "unknown" | "free" | "wall";

// Each cell holds a score, like votes: beams passing through vote "free" (down),
// beams that hit something vote "wall" (up). One wrong reading can't win, and
// the limit keeps the robot able to change its mind later.
const FREE_VOTE = -0.4;
const WALL_VOTE = 0.9;
const SCORE_LIMIT = 4;
const DECIDED = 0.6;

/** A measured hit can be this far off, so aim slightly inside the wall's surface. */
const HIT_TOLERANCE = 0.03;

/** The robot's own drawing of the building, made only from laser readings. */
export class OccupancyMap {
  readonly shape: GridShape;
  private readonly scores: Float32Array;

  constructor(shape: GridShape) {
    this.shape = shape;
    this.scores = new Float32Array(cellCount(shape));
  }

  stateOf(index: number): CellState {
    const score = this.scores[index];
    if (score >= DECIDED) return "wall";
    if (score <= -DECIDED) return "free";
    return "unknown";
  }

  /** Adds one laser scan, taken from the place where the robot believes it is. */
  addScan(pose: Pose, scan: LaserScan): void {
    const wallCells = new Set<number>();
    const freeCells = new Set<number>();

    for (const beam of scan.beams) {
      const angle = pose.heading + beam.angle;
      const freeDistance = beam.hit ? beam.distance - HIT_TOLERANCE : beam.distance;
      walkRay(this.shape, pose.x, pose.y, angle, freeDistance, (index) => {
        freeCells.add(index);
        return false;
      });
      if (beam.hit) {
        const hitCell = this.cellAlong(pose, angle, beam.distance + HIT_TOLERANCE);
        if (hitCell !== null) wallCells.add(hitCell);
      }
    }

    // Each cell gets one vote per scan. If beams disagree, "wall" is the safer answer.
    for (const index of wallCells) this.vote(index, WALL_VOTE);
    for (const index of freeCells) if (!wallCells.has(index)) this.vote(index, FREE_VOTE);
  }

  private cellAlong(pose: Pose, angle: number, distance: number): number | null {
    const { column, row } = cellAt(this.shape, {
      x: pose.x + Math.cos(angle) * distance,
      y: pose.y + Math.sin(angle) * distance,
    });
    return isInside(this.shape, column, row) ? cellIndex(this.shape, column, row) : null;
  }

  private vote(index: number, amount: number): void {
    const score = this.scores[index] + amount;
    this.scores[index] = Math.max(-SCORE_LIMIT, Math.min(SCORE_LIMIT, score));
  }
}
