import { distanceBetween, type Pose } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import type { Simulator } from "../sim/simulator.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { CellLayer } from "./cellLayer.ts";
import { drawCrashes, drawGhost, drawLaserBeams, drawMetreGrid, drawRobot } from "./drawing.ts";
import { COLORS } from "./theme.ts";

/** The colors of FLOOR, WALL and GLASS, in that order. */
const CELL_COLORS = [COLORS.floor, COLORS.wall, COLORS.glass];
const GHOST_DISTANCE = 0.05;

/** Draws the left panel: the real building and the real robot. */
export class WorldView {
  private readonly surface: CanvasSurface;
  private readonly cells: CellLayer;

  constructor(surface: CanvasSurface) {
    this.surface = surface;
    this.cells = new CellLayer(surface.shape, COLORS.floor);
  }

  draw({ building, crashes }: Simulator, robotPose: Pose, believedPose: Pose, scan: LaserScan, hiddenWalls: ReadonlySet<number>): void {
    this.surface.beginFrame();
    this.cells.draw(this.surface, (index) => (hiddenWalls.has(index) ? COLORS.hiddenWall : CELL_COLORS[building.walls[index]]));
    drawMetreGrid(this.surface);
    drawLaserBeams(this.surface, robotPose, scan);
    drawCrashes(this.surface, crashes);
    // While the guess is almost right, the ghost would only clutter the robot.
    if (distanceBetween(robotPose, believedPose) > GHOST_DISTANCE) drawGhost(this.surface, believedPose, robotPose);
    drawRobot(this.surface, robotPose);
  }
}
