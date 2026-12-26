import { cellCount, type GridShape } from "../shared/grid.ts";
import type { CanvasSurface } from "./canvasSurface.ts";
import type { Rgb } from "./theme.ts";

/** Paints one color per grid cell. Colors fade smoothly when a cell changes. */
export class CellLayer {
  private readonly image: ImageData;
  private readonly buffer: HTMLCanvasElement;
  /** The colors on screen right now. Kept as decimals so slow fades don't get stuck. */
  private readonly shown: Float32Array;

  constructor(shape: GridShape, startColor: Rgb) {
    this.buffer = document.createElement("canvas");
    this.buffer.width = shape.columns;
    this.buffer.height = shape.rows;
    this.image = new ImageData(shape.columns, shape.rows);
    this.shown = new Float32Array(cellCount(shape) * 3);
    this.image.data.fill(255);
    for (let i = 0; i < this.shown.length; i++) this.shown[i] = startColor[i % 3];
  }

  /** `blend` is how far each color moves towards its target this frame: 1 is instantly. */
  draw(surface: CanvasSurface, colorOf: (index: number) => Rgb, blend = 1): void {
    const { shown, image } = this;
    for (let index = 0; index * 3 < shown.length; index++) {
      const target = colorOf(index);
      for (let channel = 0; channel < 3; channel++) {
        const i = index * 3 + channel;
        shown[i] += (target[channel] - shown[i]) * blend;
        image.data[index * 4 + channel] = shown[i];
      }
    }
    this.buffer.getContext("2d")!.putImageData(image, 0, 0);
    surface.context.imageSmoothingEnabled = false;
    surface.context.drawImage(this.buffer, surface.left, surface.top, surface.widthInMetres, surface.heightInMetres);
  }
}
