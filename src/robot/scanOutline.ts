import type { Point } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";

/** One spot where the laser hit a wall, seen from the robot. */
export interface OutlinePoint extends Point {
  /** The direction the wall faces, towards the robot. Null at corners and loose spots. */
  normal: Point | null;
}

/** Points this close together are used to work out which way a wall faces. In metres. */
const WALL_PIECE = 0.2;
const MAX_NEIGHBOURS = 12;
/** A piece of wall must be this straight, in metres. */
const MAX_ROUGHNESS = 0.03;
/** Two walls face the same way if their directions differ by less than about 45 degrees. */
const SAME_WAY = 0.7;

/** A laser scan, prepared for comparing it with other scans. */
export class ScanOutline {
  /** Per beam: how far it went. */
  readonly distances: number[];
  /** Per beam: where it hit a wall, or null if it hit nothing. */
  readonly points: (OutlinePoint | null)[];
  /** How many beams hit a wall. */
  readonly hitCount: number;

  constructor(scan: LaserScan) {
    this.distances = scan.beams.map((beam) => beam.distance);
    this.points = scan.beams.map(({ angle, distance, hit }) =>
      hit ? { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance, normal: null } : null,
    );
    this.hitCount = this.points.filter((point) => point !== null).length;
    this.points.forEach((point, beam) => {
      if (point) point.normal = this.findNormal(point, beam);
    });
  }

  /** The beam that points in this direction. The beams are spread evenly over the circle. */
  beamTowards(angle: number): number {
    const count = this.points.length;
    const beam = Math.round((angle / (2 * Math.PI)) * count) % count;
    return beam < 0 ? beam + count : beam;
  }

  /**
   * Can a wall facing this way be the wall this beam hit? Walls have two sides, and
   * the robot must not mistake the back of a wall for the front.
   */
  facesSameWay(beam: number, normal: Point | null): boolean {
    const own = this.pointAt(beam)?.normal;
    return !own || !normal || own.x * normal.x + own.y * normal.y > SAME_WAY;
  }

  /** The point of a beam. Counts on past the last beam to the first one. */
  pointAt(beam: number): OutlinePoint | null {
    const count = this.points.length;
    return this.points[((beam % count) + count) % count];
  }

  /** Fits a straight line through the neighbouring points. The normal is perpendicular to it. */
  private findNormal(point: Point, beam: number): Point | null {
    const piece: Point[] = [point];
    for (const direction of [-1, 1]) {
      for (let i = 1; i <= MAX_NEIGHBOURS; i++) {
        const neighbour = this.pointAt(beam + direction * i);
        if (!neighbour || Math.hypot(neighbour.x - point.x, neighbour.y - point.y) > WALL_PIECE) break;
        piece.push(neighbour);
      }
    }
    if (piece.length < 3) return null;

    const middleX = piece.reduce((sum, p) => sum + p.x, 0) / piece.length;
    const middleY = piece.reduce((sum, p) => sum + p.y, 0) / piece.length;
    let xx = 0;
    let xy = 0;
    let yy = 0;
    for (const { x, y } of piece) {
      xx += (x - middleX) ** 2;
      xy += (x - middleX) * (y - middleY);
      yy += (y - middleY) ** 2;
    }
    const wallAngle = 0.5 * Math.atan2(2 * xy, xx - yy);
    const normal = { x: -Math.sin(wallAngle), y: Math.cos(wallAngle) };
    const roughness = Math.sqrt(
      piece.reduce((sum, p) => sum + ((p.x - middleX) * normal.x + (p.y - middleY) * normal.y) ** 2, 0) / piece.length,
    );
    if (roughness > MAX_ROUGHNESS) return null;
    const facesAway = normal.x * point.x + normal.y * point.y > 0;
    return facesAway ? { x: -normal.x, y: -normal.y } : normal;
  }
}
