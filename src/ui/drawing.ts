import type { Pose } from "../shared/geometry.ts";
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
