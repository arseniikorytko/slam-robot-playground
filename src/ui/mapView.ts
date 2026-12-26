import type { CellState } from "../robot/occupancyMap.ts";
import type { Robot } from "../robot/robot.ts";
import type { Point, Pose } from "../shared/geometry.ts";
import { cellCenter } from "../shared/grid.ts";
import type { Building } from "../sim/building.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { CellLayer } from "./cellLayer.ts";
import { drawMetreGrid, drawPath, drawRealWalls, drawRobot, drawTrail } from "./drawing.ts";
import { COLORS, type Rgb } from "./theme.ts";

const CELL_COLORS: Record<CellState, Rgb> = {
  unknown: COLORS.unknown,
  free: COLORS.mapFree,
  wall: COLORS.mapWall,
};
/** How quickly a newly discovered cell fades in. */
const FADE = 0.15;

/** Draws the right panel: only what the robot itself knows or believes. */
export class MapView {
  private readonly surface: CanvasSurface;
  private readonly cells: CellLayer;

  constructor(surface: CanvasSurface) {
    this.surface = surface;
    this.cells = new CellLayer(surface.shape, COLORS.unknown);
  }

  /** Pass `realBuilding` to show its walls on top, for comparison. */
  draw({ map, path }: Robot, believedPose: Pose, trail: Point[], realBuilding: Building | null): void {
    this.surface.beginFrame();
    this.cells.draw(this.surface, (index) => CELL_COLORS[map.stateOf(index)], FADE);
    drawMetreGrid(this.surface);
    if (realBuilding) drawRealWalls(this.surface, realBuilding);
    drawTrail(this.surface, [...trail, believedPose]);
    if (path) drawPath(this.surface, path.map((index) => cellCenter(map.shape, index)));
    drawRobot(this.surface, believedPose);
  }
}
