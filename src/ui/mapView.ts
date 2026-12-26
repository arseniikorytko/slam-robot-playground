import type { CellState } from "../robot/occupancyMap.ts";
import type { Robot } from "../robot/robot.ts";
import { distanceBetween, type Point, type Pose } from "../shared/geometry.ts";
import { cellCenter } from "../shared/grid.ts";
import type { Building } from "../sim/building.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import { CellLayer } from "./cellLayer.ts";
import { drawBreadcrumbs, drawMetreGrid, drawPath, drawRealWalls, drawRobot, drawTrail } from "./drawing.ts";
import { COLORS, type Rgb } from "./theme.ts";

/** How quickly a newly discovered cell fades in. */
const FADE = 0.15;
/** How quickly corrected breadcrumbs move to their new place, and how far they may glide, in metres. */
const GLIDE = 0.15;
const MAX_GLIDE = 3;

/** Draws the right panel: only what the robot itself knows or believes. */
export class MapView {
  private readonly surface: CanvasSurface;
  private readonly cells: CellLayer;

  /** The breadcrumbs as shown on screen. After a correction they glide to their new places. */
  private crumbs: Point[] = [];

  constructor(surface: CanvasSurface) {
    this.surface = surface;
    this.cells = new CellLayer(surface.shape, COLORS.unknown);
  }

  /** Pass `realBuilding` to show its walls on top, for comparison. */
  draw({ map, path, estimator }: Robot, believedPose: Pose, trail: Point[], realBuilding: Building | null): void {
    this.surface.beginFrame();
    const colors: Record<CellState, Rgb> = {
      unknown: COLORS.unknown,
      free: COLORS.mapFree,
      wall: COLORS.mapWall,
      glass: COLORS.glass,
    };
    this.cells.draw(this.surface, (index) => colors[map.stateOf(index)], FADE);
    drawMetreGrid(this.surface);
    if (realBuilding) drawRealWalls(this.surface, realBuilding);
    this.moveCrumbs(estimator.breadcrumbs.map((crumb) => crumb.pose));
    drawBreadcrumbs(this.surface, this.crumbs, estimator.recognized);
    drawTrail(this.surface, [...(this.crumbs.length > 0 ? this.crumbs : trail), believedPose]);
    if (path) drawPath(this.surface, path.map((index) => cellCenter(map.shape, index)));
    drawRobot(this.surface, believedPose);
  }

  private moveCrumbs(targets: Point[]): void {
    this.crumbs = targets.map((target, i) => {
      const shown = this.crumbs[i];
      // A large jump means that a new run has started.
      if (!shown || distanceBetween(shown, target) > MAX_GLIDE) return target;
      return { x: shown.x + (target.x - shown.x) * GLIDE, y: shown.y + (target.y - shown.y) * GLIDE };
    });
  }
}
