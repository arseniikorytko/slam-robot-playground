import type { Point, Pose } from "../shared/geometry.ts";
import { cellAt, cellCount, cellIndex, isInside, type GridShape } from "../shared/grid.ts";
import type { LaserBeam, LaserScan } from "../shared/laserScan.ts";
import { walkRay } from "../shared/raycast.ts";

export type CellState = "unknown" | "free" | "wall";

// Each cell holds a score, like votes: beams passing through vote "free" (down),
// beams that hit something vote "wall" (up). One wrong reading can't win, and
// the limit keeps the robot able to change its mind later.
const FREE_VOTE = -0.4;
const WALL_VOTE = 0.9;
const SCORE_LIMIT = 4;
const DECIDED = 0.6;

/** If the beam crosses two cell edges this close together, we can't tell which cell it hit. */
const MIN_EDGE_SPACING = 0.04;

/** The robot's own drawing of the building, made only from laser readings. */
export class OccupancyMap {
  readonly shape: GridShape;
  /** How many cells are no longer unknown. */
  knownCells = 0;
  private readonly scores: Float32Array;
  private readonly states: CellState[];

  constructor(shape: GridShape) {
    this.shape = shape;
    this.scores = new Float32Array(cellCount(shape));
    this.states = new Array(cellCount(shape)).fill("unknown");
  }

  stateOf(index: number): CellState {
    return this.states[index];
  }

  /** What the robot thinks is at this position, in metres. */
  stateAt(point: Point): CellState {
    const { column, row } = cellAt(this.shape, point);
    return isInside(this.shape, column, row) ? this.stateOf(cellIndex(this.shape, column, row)) : "unknown";
  }

  /** Adds one laser scan, taken from the place where the robot believes it is. */
  addScan(pose: Pose, scan: LaserScan): void {
    // Per cell: how many beams hit it, minus how many passed through it.
    const balance = new Map<number, number>();
    const count = (index: number, amount: number) => balance.set(index, (balance.get(index) ?? 0) + amount);

    for (const beam of scan.beams) {
      const { freeCells, wallCell } = this.readBeam(pose, beam);
      for (const index of freeCells) count(index, -1);
      if (wallCell !== null) count(wallCell, 1);
    }

    // Each cell gets one vote per scan, decided by the majority of its beams.
    for (const [index, hitsMinusPasses] of balance) {
      if (hitsMinusPasses !== 0) this.vote(index, hitsMinusPasses > 0 ? WALL_VOTE : FREE_VOTE);
    }
  }

  /** Which cells did this beam pass through, and which one did it hit? */
  private readBeam(pose: Pose, beam: LaserBeam): { freeCells: number[]; wallCell: number | null } {
    const cells: number[] = [];
    const edges: number[] = []; // the distance at which the beam enters each cell
    const furthest = beam.hit ? beam.distance + 2 * MIN_EDGE_SPACING : beam.distance;
    walkRay(this.shape, pose.x, pose.y, pose.heading + beam.angle, furthest, (index, distance) => {
      cells.push(index);
      edges.push(distance);
      return false;
    });
    if (!beam.hit) return { freeCells: cells, wallCell: null };

    // Walls begin at a cell's edge, so the beam really stopped at the edge closest to the measurement.
    let hit = 0;
    for (let i = 1; i < edges.length; i++) {
      if (Math.abs(edges[i] - beam.distance) < Math.abs(edges[hit] - beam.distance)) hit = i;
    }
    // Near a corner, two edges lie so close together that this would be a guess. Don't guess.
    const isClear =
      edges[hit] - (edges[hit - 1] ?? -Infinity) >= MIN_EDGE_SPACING &&
      (edges[hit + 1] ?? Infinity) - edges[hit] >= MIN_EDGE_SPACING;
    if (isClear) return { freeCells: cells.slice(0, hit), wallCell: cells[hit] };
    const certain = cells.filter((_, i) => (edges[i + 1] ?? Infinity) <= beam.distance - MIN_EDGE_SPACING);
    return { freeCells: certain, wallCell: null };
  }

  private vote(index: number, amount: number): void {
    const score = this.scores[index] + amount;
    this.scores[index] = Math.max(-SCORE_LIMIT, Math.min(SCORE_LIMIT, score));
    const isDecided = Math.abs(score) >= DECIDED;
    if (isDecided && this.states[index] === "unknown") this.knownCells++;
    // In between, the cell keeps its old state. Once seen, it never becomes unknown again,
    // or a drifting robot would keep "discovering" places it already knows.
    if (score >= DECIDED) this.states[index] = "wall";
    if (score <= -DECIDED) this.states[index] = "free";
  }
}
