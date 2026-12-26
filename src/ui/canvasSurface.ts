import { leftOf, topOf, type GridShape } from "../shared/grid.ts";
import type { Point } from "../shared/geometry.ts";

/** A canvas that is measured in metres instead of pixels, and stays sharp on any screen. */
export class CanvasSurface {
  readonly canvas: HTMLCanvasElement;
  readonly context: CanvasRenderingContext2D;
  readonly shape: GridShape;

  constructor(canvas: HTMLCanvasElement, shape: GridShape) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d")!;
    this.shape = shape;
  }

  /** Call at the start of every frame, before drawing. */
  beginFrame(): void {
    const width = Math.round(this.canvas.clientWidth * devicePixelRatio);
    const height = Math.round(this.canvas.clientHeight * devicePixelRatio);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const pixelsPerMetre = width / this.widthInMetres;
    this.context.setTransform(pixelsPerMetre, 0, 0, pixelsPerMetre, -this.left * pixelsPerMetre, -this.top * pixelsPerMetre);
    this.context.clearRect(this.left, this.top, this.widthInMetres, this.heightInMetres);
  }

  /** Converts a mouse position into metres. */
  pointFromMouse(event: MouseEvent): Point {
    const bounds = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * this.widthInMetres + this.left,
      y: ((event.clientY - bounds.top) / bounds.height) * this.heightInMetres + this.top,
    };
  }

  /** The position of the canvas's top left corner, in metres. */
  get left(): number {
    return leftOf(this.shape, 0);
  }

  get top(): number {
    return topOf(this.shape, 0);
  }

  get widthInMetres(): number {
    return this.shape.columns * this.shape.cellSize;
  }

  get heightInMetres(): number {
    return this.shape.rows * this.shape.cellSize;
  }
}
