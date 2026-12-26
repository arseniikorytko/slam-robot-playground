import type { Point, Pose } from "../shared/geometry.ts";
import { cellIndex, isInside, leftOf, topOf } from "../shared/grid.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import type { Link } from "../robot/poseGraph.ts";
import { GLASS, WALL, type Building } from "../sim/building.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { COLORS } from "./theme.ts";

/** Faint lines, one metre apart, to give a sense of scale. */
export function drawMetreGrid({ context, left, top, widthInMetres, heightInMetres }: CanvasSurface): void {
  const right = left + widthInMetres;
  const bottom = top + heightInMetres;
  context.beginPath();
  for (let x = Math.ceil(left); x < right; x++) {
    context.moveTo(x, top);
    context.lineTo(x, bottom);
  }
  for (let y = Math.ceil(top); y < bottom; y++) {
    context.moveTo(left, y);
    context.lineTo(right, y);
  }
  context.strokeStyle = COLORS.gridLine;
  context.lineWidth = 0.02;
  context.stroke();
}

export function drawLaserBeams({ context }: CanvasSurface, pose: Pose, scan: LaserScan): void {
  const endOf = (beam: LaserScan["beams"][number]) => ({
    x: pose.x + Math.cos(pose.heading + beam.angle) * beam.distance,
    y: pose.y + Math.sin(pose.heading + beam.angle) * beam.distance,
  });

  context.beginPath();
  for (const beam of scan.beams) {
    const end = endOf(beam);
    context.moveTo(pose.x, pose.y);
    context.lineTo(end.x, end.y);
  }
  context.strokeStyle = COLORS.beam;
  context.lineWidth = 0.02;
  context.stroke();

  // A dot wherever a beam hits something.
  context.fillStyle = COLORS.beamHit;
  for (const beam of scan.beams) {
    if (!beam.hit) continue;
    const end = endOf(beam);
    context.fillRect(end.x - 0.025, end.y - 0.025, 0.05, 0.05);
  }
}

/** Where the robot has been. */
export function drawTrail({ context }: CanvasSurface, trail: Point[]): void {
  traceLine(context, trail);
  context.strokeStyle = COLORS.trail;
  context.lineWidth = 0.04;
  context.stroke();
}

/** Where the robot wants to go: a dashed line that ends in a ring. */
export function drawPath({ context }: CanvasSurface, path: Point[]): void {
  const goal = path.at(-1);
  if (!goal) return;
  context.strokeStyle = COLORS.path;
  context.lineWidth = 0.04;
  context.setLineDash([0.12, 0.1]);
  traceLine(context, path);
  context.stroke();
  context.setLineDash([]);
  context.beginPath();
  context.arc(goal.x, goal.y, 0.12, 0, Math.PI * 2);
  context.stroke();
}

export function drawCrashes({ context }: CanvasSurface, crashes: Point[]): void {
  context.beginPath();
  for (const { x, y } of crashes) {
    context.moveTo(x - 0.12, y - 0.12);
    context.lineTo(x + 0.12, y + 0.12);
    context.moveTo(x + 0.12, y - 0.12);
    context.lineTo(x - 0.12, y + 0.12);
  }
  context.strokeStyle = COLORS.crash;
  context.lineWidth = 0.06;
  context.stroke();
}

function traceLine(context: CanvasRenderingContext2D, points: Point[]): void {
  context.beginPath();
  context.lineJoin = "round";
  for (const { x, y } of points) context.lineTo(x, y);
}

export function drawRobot({ context }: CanvasSurface, pose: Pose): void {
  context.save();
  context.translate(pose.x, pose.y);
  context.rotate(pose.heading);

  context.shadowColor = COLORS.robot;
  context.shadowBlur = 18;
  context.fillStyle = COLORS.robot;
  context.beginPath();
  context.arc(0, 0, ROBOT_RADIUS, 0, Math.PI * 2);
  context.fill();

  // A small arrow shows which way the robot faces.
  context.shadowBlur = 0;
  context.fillStyle = COLORS.robotNose;
  context.beginPath();
  context.moveTo(0.13, 0);
  context.lineTo(-0.06, 0.09);
  context.lineTo(-0.02, 0);
  context.lineTo(-0.06, -0.09);
  context.fill();
  context.restore();
}

/** Where the robot believes it is: a dashed outline, tied to the real robot by a line. */
export function drawGhost({ context }: CanvasSurface, believed: Pose, real: Pose): void {
  context.strokeStyle = COLORS.ghost;
  context.lineWidth = 0.03;
  context.setLineDash([0.08, 0.06]);
  context.beginPath();
  context.moveTo(real.x, real.y);
  context.lineTo(believed.x, believed.y);
  context.stroke();

  context.beginPath();
  context.arc(believed.x, believed.y, ROBOT_RADIUS, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  context.beginPath();
  context.moveTo(believed.x, believed.y);
  context.lineTo(
    believed.x + Math.cos(believed.heading) * ROBOT_RADIUS,
    believed.y + Math.sin(believed.heading) * ROBOT_RADIUS,
  );
  context.stroke();
}

/** Outlines the real walls and glass, to compare them with the robot's map. */
export function drawRealWalls(surface: CanvasSurface, building: Building): void {
  outline(surface, building, WALL, COLORS.realWall);
  outline(surface, building, GLASS, COLORS.realGlass);
}

function outline({ context }: CanvasSurface, { shape, walls }: Building, material: number, color: string): void {
  const isMaterial = (column: number, row: number) =>
    isInside(shape, column, row) && walls[cellIndex(shape, column, row)] === material;

  context.beginPath();
  for (let row = 0; row <= shape.rows; row++) {
    for (let column = 0; column <= shape.columns; column++) {
      const x = leftOf(shape, column);
      const y = topOf(shape, row);
      // Draw a line along every edge of the material.
      if (isMaterial(column, row) !== isMaterial(column - 1, row)) {
        context.moveTo(x, y);
        context.lineTo(x, y + shape.cellSize);
      }
      if (isMaterial(column, row) !== isMaterial(column, row - 1)) {
        context.moveTo(x, y);
        context.lineTo(x + shape.cellSize, y);
      }
    }
  }
  context.strokeStyle = color;
  context.lineWidth = 0.03;
  context.stroke();
}

/** The robot's breadcrumbs as dots, with lines between those that show the same place. */
export function drawBreadcrumbs({ context }: CanvasSurface, crumbs: Point[], recognized: readonly Link[]): void {
  context.strokeStyle = COLORS.recognized;
  context.lineWidth = 0.02;
  context.beginPath();
  for (const { from, to } of recognized) {
    if (!crumbs[from] || !crumbs[to]) continue;
    context.moveTo(crumbs[from].x, crumbs[from].y);
    context.lineTo(crumbs[to].x, crumbs[to].y);
  }
  context.stroke();

  context.fillStyle = COLORS.breadcrumb;
  for (const { x, y } of crumbs) {
    context.beginPath();
    context.arc(x, y, 0.04, 0, Math.PI * 2);
    context.fill();
  }
}
