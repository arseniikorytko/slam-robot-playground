import type { Point } from "../shared/geometry.ts";
import { cellIndex, distanceToCell, isInside } from "../shared/grid.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { FLOOR, GLASS, isFence, touchesWall, WALL, type Building } from "../sim/building.ts";
import type { CanvasSurface } from "./canvasSurface.ts";

export type Tool = "draw-wall" | "draw-glass" | "erase" | "place-robot";
type Brush = Exclude<Tool, "place-robot">;

/** What each brush leaves behind, and its width in cells. Two cells keep diagonal walls free of gaps. */
const BRUSHES: Record<Brush, { material: number; width: number }> = {
  "draw-wall": { material: WALL, width: 2 },
  "draw-glass": { material: GLASS, width: 2 },
  erase: { material: FLOOR, width: 5 },
};

interface EditorOptions {
  surface: CanvasSurface;
  getBuilding: () => Building;
  /** A circle around the robot where no walls can be drawn. */
  getProtectedZone: () => { center: Point; radius: number };
  onRobotPlaced: () => void;
  onWallsChanged: () => void;
  /** The mouse button was released after drawing or erasing. */
  onStrokeEnd: () => void;
}

/** Turns mouse movements on the left panel into walls and glass. */
export class BuildingEditor {
  tool: Tool = "draw-wall";
  private readonly options: EditorOptions;
  private strokeStart: Point | null = null;
  private lastPoint: Point | null = null;

  constructor(options: EditorOptions) {
    this.options = options;
    const { canvas } = options.surface;
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      this.strokeStart = this.lastPoint = options.surface.pointFromMouse(event);
      this.applyTool(this.lastPoint);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (this.lastPoint) this.applyTool(this.readPoint(event));
    });
    const endStroke = () => {
      this.strokeStart = this.lastPoint = null;
      if (this.tool !== "place-robot") options.onStrokeEnd();
    };
    canvas.addEventListener("pointerup", endStroke);
    canvas.addEventListener("pointercancel", endStroke);
  }

  /** Holding Shift keeps the line perfectly horizontal or vertical. */
  private readPoint(event: PointerEvent): Point {
    const point = this.options.surface.pointFromMouse(event);
    const start = this.strokeStart;
    if (!event.shiftKey || !start) return point;
    const isMostlyHorizontal = Math.abs(point.x - start.x) > Math.abs(point.y - start.y);
    return isMostlyHorizontal ? { x: point.x, y: start.y } : { x: start.x, y: point.y };
  }

  private applyTool(point: Point): void {
    if (this.tool === "place-robot") this.placeRobot(point);
    else this.paintLine(this.lastPoint ?? point, point, this.tool);
    this.lastPoint = point;
  }

  private placeRobot({ x, y }: Point): void {
    const building = this.options.getBuilding();
    if (touchesWall(building, x, y, ROBOT_RADIUS)) return;
    building.robotStart = { ...building.robotStart, x, y };
    this.options.onRobotPlaced();
  }

  /** The mouse can jump far between two events, so fill in every step along the way. */
  private paintLine(from: Point, to: Point, brush: Brush): void {
    const { cellSize } = this.options.getBuilding().shape;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (cellSize / 2));
    for (let step = 0; step <= steps; step++) {
      const progress = steps === 0 ? 0 : step / steps;
      this.stampBrush(from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress, brush);
    }
    this.options.onWallsChanged();
  }

  private stampBrush(x: number, y: number, brush: Brush): void {
    const { shape, walls } = this.options.getBuilding();
    const { center, radius } = this.options.getProtectedZone();
    const { material, width } = BRUSHES[brush];
    const left = Math.round(x / shape.cellSize - width / 2);
    const top = Math.round(y / shape.cellSize - width / 2);

    for (let row = top; row < top + width; row++) {
      for (let column = left; column < left + width; column++) {
        if (!isInside(shape, column, row) || isFence(shape, column, row)) continue;
        const isProtected = distanceToCell(shape, column, row, center.x, center.y) < radius;
        if (material !== FLOOR && isProtected) continue;
        walls[cellIndex(shape, column, row)] = material;
      }
    }
  }
}
