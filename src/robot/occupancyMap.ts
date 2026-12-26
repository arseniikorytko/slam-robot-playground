import { distanceBetween, type Point, type Pose } from "../shared/geometry.ts";
import { cellAt, cellCount, cellIndex, isInside, type GridShape } from "../shared/grid.ts";
import type { LaserBeam, LaserScan } from "../shared/laserScan.ts";
import { walkRay } from "../shared/raycast.ts";

/** The laser finds walls. Glass is what the robot felt, but never saw. */
export type CellState = "unknown" | "free" | "wall" | "glass";

// Each cell holds a score, like votes: beams passing through vote "free" (down),
// beams that hit something vote "wall" (up). One wrong reading can't win, and
// the limit keeps the robot able to change its mind later.
const FREE_VOTE = -0.4;
const WALL_VOTE = 0.9;
const SCORE_LIMIT = 4;
const DECIDED = 0.6;

/**
 * One hit outweighs this many beams passing by. Otherwise thin pillars disappear
 * from the map when they lie across two cells.
 */
const HIT_WEIGHT = 3;
/** How much one beam changes what the map knows about a wall's exact place. */
const SHIFT_RATE = 0.05;
/** If the beam crosses two cell edges this close together, we can't tell which cell it hit. */
const MIN_EDGE_SPACING = 0.04;

/** The robot's own drawing of the building, made from laser readings and touches. */
export class OccupancyMap {
  readonly shape: GridShape;
  /** How many cells are no longer unknown. */
  knownCells = 0;
  private readonly scores: Float32Array;
  private readonly states: CellState[];
  private readonly isGlass: Uint8Array;
  // Real walls don't line up with the grid once the robot has drifted,
  // so each wall cell remembers how far off the measured wall is.
  private readonly shiftX: Float32Array;
  private readonly shiftY: Float32Array;

  // Work space for adding a scan. Reused, because creating new lists 20 times per second is slow.
  /** Per cell: beams that hit it (counted extra) minus beams that passed through it. */
  private readonly balance: Int32Array;
  private readonly isTouched: Uint8Array;
  private readonly touched: Int32Array;
  private touchedCount = 0;
  /** The cells that one beam crosses, and the distance at which it enters each of them. */
  private readonly cells: number[] = [];
  private readonly edges: number[] = [];

  constructor(shape: GridShape) {
    this.shape = shape;
    this.scores = new Float32Array(cellCount(shape));
    this.states = new Array(cellCount(shape)).fill("unknown");
    this.isGlass = new Uint8Array(cellCount(shape));
    this.balance = new Int32Array(cellCount(shape));
    this.isTouched = new Uint8Array(cellCount(shape));
    this.touched = new Int32Array(cellCount(shape));
    this.shiftX = new Float32Array(cellCount(shape));
    this.shiftY = new Float32Array(cellCount(shape));
  }

  stateOf(index: number): CellState {
    // If the laser does see something here, it wasn't glass after all.
    return this.isGlass[index] && this.states[index] !== "wall" ? "glass" : this.states[index];
  }

  /** Is there something the robot can't drive through? */
  isObstacle(index: number): boolean {
    const state = this.stateOf(index);
    return state === "wall" || state === "glass";
  }

  /** What the robot thinks is at this position, in metres. */
  stateAt(point: Point): CellState {
    const { column, row } = cellAt(this.shape, point);
    return isInside(this.shape, column, row) ? this.stateOf(cellIndex(this.shape, column, row)) : "unknown";
  }

  /** The indexes of all cells in this state. */
  findCells(state: CellState): number[] {
    const found: number[] = [];
    for (let index = 0; index < cellCount(this.shape); index++) if (this.stateOf(index) === state) found.push(index);
    return found;
  }

  removeGlass(): void {
    this.isGlass.fill(0);
  }

  /** Marks a straight pane of glass. The laser's votes can't remove it, because the laser can't see it. */
  addGlass(from: Point, to: Point): void {
    const steps = Math.ceil(distanceBetween(from, to) / (this.shape.cellSize / 2));
    for (let step = 0; step <= steps; step++) {
      const progress = steps === 0 ? 0 : step / steps;
      const point = { x: from.x + (to.x - from.x) * progress, y: from.y + (to.y - from.y) * progress };
      const { column, row } = cellAt(this.shape, point);
      if (isInside(this.shape, column, row)) this.isGlass[cellIndex(this.shape, column, row)] = 1;
    }
  }

  /** How far a wall cell must be moved to match the laser hits, in metres. */
  shiftOf(index: number): Point {
    return { x: this.shiftX[index], y: this.shiftY[index] };
  }

  /**
   * Adds one laser scan, taken from the place where the robot believes it is.
   * With `votes` it counts as several scans, for when only a few were saved.
   */
  addScan(pose: Pose, scan: LaserScan, votes = 1): void {
    const shiftRate = 1 - (1 - SHIFT_RATE) ** votes;
    for (const beam of scan.beams) this.readBeam(pose, beam, shiftRate);

    // Each cell gets one vote per scan, decided by the majority of its beams.
    for (let i = 0; i < this.touchedCount; i++) {
      const index = this.touched[i];
      const hitsMinusPasses = this.balance[index];
      if (hitsMinusPasses !== 0) this.vote(index, votes * (hitsMinusPasses > 0 ? WALL_VOTE : FREE_VOTE));
      this.balance[index] = 0;
      this.isTouched[index] = 0;
    }
    this.touchedCount = 0;
  }

  /** Copies cells from an older map, wherever this map doesn't know anything yet. */
  fillGapsFrom(older: OccupancyMap): void {
    this.states.forEach((state, index) => {
      if (state !== "unknown" || older.states[index] === "unknown") return;
      this.states[index] = older.states[index];
      this.scores[index] = older.scores[index];
      this.shiftX[index] = older.shiftX[index];
      this.shiftY[index] = older.shiftY[index];
      this.knownCells++;
    });
  }

  /** Which cells did this beam pass through, and which one did it hit? */
  private readBeam(pose: Pose, { angle, distance, hit }: LaserBeam, shiftRate: number): void {
    const { cells, edges } = this;
    const direction = pose.heading + angle;
    const furthest = hit ? distance + 2 * MIN_EDGE_SPACING : distance;
    let count = 0;
    walkRay(this.shape, pose.x, pose.y, direction, furthest, (index, edge) => {
      cells[count] = index;
      edges[count] = edge;
      count++;
      return false;
    });
    if (!hit) {
      for (let i = 0; i < count; i++) this.addToBalance(cells[i], -1);
      return;
    }

    // Walls begin at a cell's edge, so the beam really stopped at the edge closest to the measurement.
    let wall = 0;
    for (let i = 1; i < count; i++) {
      if (Math.abs(edges[i] - distance) < Math.abs(edges[wall] - distance)) wall = i;
    }
    // Near a corner, two edges lie so close together that this would be a guess. Don't guess.
    const isClear =
      count > 0 &&
      (wall === 0 || edges[wall] - edges[wall - 1] >= MIN_EDGE_SPACING) &&
      (wall === count - 1 || edges[wall + 1] - edges[wall] >= MIN_EDGE_SPACING);
    if (isClear) {
      for (let i = 0; i < wall; i++) this.addToBalance(cells[i], -1);
      this.addToBalance(cells[wall], HIT_WEIGHT);
      this.updateShift(cells[wall], direction, distance - edges[wall], shiftRate);
      return;
    }
    // Only the cells that the beam has certainly left behind are free.
    for (let i = 0; i < count - 1 && edges[i + 1] <= distance - MIN_EDGE_SPACING; i++) this.addToBalance(cells[i], -1);
  }

  private addToBalance(index: number, amount: number): void {
    if (!this.isTouched[index]) {
      this.isTouched[index] = 1;
      this.touched[this.touchedCount++] = index;
    }
    this.balance[index] += amount;
  }

  /** Slowly moves the cell towards the measured hit, so noise averages out. */
  private updateShift(index: number, angle: number, distance: number, rate: number): void {
    this.shiftX[index] += (Math.cos(angle) * distance - this.shiftX[index]) * rate;
    this.shiftY[index] += (Math.sin(angle) * distance - this.shiftY[index]) * rate;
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
