import type { OccupancyMap } from "../robot/occupancyMap.ts";
import type { Pose } from "../shared/geometry.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { CellLayer } from "./cellLayer.ts";
import { drawMetreGrid, drawRobot } from "./drawing.ts";
import { COLORS, type Rgb } from "./theme.ts";

const CELL_COLORS: Record<string, Rgb> = {
  unknown: COLORS.unknown,
  free: COLORS.mapFree,
  wall: COLORS.mapWall,
};

/** Draws the right panel: only what the robot itself knows or believes. */
export class MapView {
  private readonly surface: CanvasSurface;
  private readonly cells: CellLayer;

  constructor(surface: CanvasSurface) {
    this.surface = surface;
    this.cells = new CellLayer(surface.shape, COLORS.unknown);
  }

  draw(map: OccupancyMap, believedPose: Pose): void {
    this.surface.beginFrame();
    this.cells.draw(this.surface, (index) => CELL_COLORS[map.stateOf(index)], 0.15);
    drawMetreGrid(this.surface);
    drawRobot(this.surface, believedPose);
  }
}
