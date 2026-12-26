import type { Pose } from "../shared/geometry.ts";
import type { LaserScan } from "../shared/laserScan.ts";
import type { Simulator } from "../sim/simulator.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { CellLayer } from "./cellLayer.ts";
import { drawCrashes, drawLaserBeams, drawMetreGrid, drawRobot } from "./drawing.ts";
import { COLORS } from "./theme.ts";

/** Draws the left panel: the real building and the real robot. */
export class WorldView {
  private readonly surface: CanvasSurface;
  private readonly cells: CellLayer;

  constructor(surface: CanvasSurface) {
    this.surface = surface;
    this.cells = new CellLayer(surface.shape, COLORS.floor);
  }

  draw({ building, crashes }: Simulator, robotPose: Pose, scan: LaserScan): void {
    this.surface.beginFrame();
    this.cells.draw(this.surface, (index) => (building.walls[index] ? COLORS.wall : COLORS.floor));
    drawMetreGrid(this.surface);
    drawLaserBeams(this.surface, robotPose, scan);
    drawCrashes(this.surface, crashes);
    drawRobot(this.surface, robotPose);
  }
}
