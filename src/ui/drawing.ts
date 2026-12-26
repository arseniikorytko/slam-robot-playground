import type { Point, Pose } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { COLORS } from "./theme.ts";

/** Faint lines, one metre apart, to give a sense of scale. */
export function drawMetreGrid({ context, widthInMetres, heightInMetres }: CanvasSurface): void {
  context.beginPath();
  for (let x = 1; x < widthInMetres; x++) {
    context.moveTo(x, 0);
    context.lineTo(x, heightInMetres);
  }
  for (let y = 1; y < heightInMetres; y++) {
    context.moveTo(0, y);
    context.lineTo(widthInMetres, y);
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
