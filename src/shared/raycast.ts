import { cellAt, cellIndex, isInside, leftOf, topOf, type GridShape } from "./grid.ts";

/**
 * Walks along a straight ray and visits every grid cell it passes through, in order.
 * `distance` is how far along the ray the cell begins. Return true to stop.
 */
export function walkRay(
  shape: GridShape,
  x: number,
  y: number,
  angle: number,
  maxDistance: number,
  visit: (index: number, distance: number) => boolean,
): void {
  const directionX = Math.cos(angle);
  const directionY = Math.sin(angle);
  const stepX = directionX > 0 ? 1 : -1;
  const stepY = directionY > 0 ? 1 : -1;
  let { column, row } = cellAt(shape, { x, y });

  // Distance along the ray between two vertical (or horizontal) grid lines...
  const gapX = directionX === 0 ? Infinity : shape.cellSize / Math.abs(directionX);
  const gapY = directionY === 0 ? Infinity : shape.cellSize / Math.abs(directionY);
  // ...and to the next line of each kind.
  const nextLineX = leftOf(shape, column + (stepX > 0 ? 1 : 0));
  const nextLineY = topOf(shape, row + (stepY > 0 ? 1 : 0));
  let nextX = directionX === 0 ? Infinity : (nextLineX - x) / directionX;
  let nextY = directionY === 0 ? Infinity : (nextLineY - y) / directionY;

  let distance = 0;
  while (distance <= maxDistance && isInside(shape, column, row)) {
    if (visit(cellIndex(shape, column, row), distance)) return;
    if (nextX < nextY) {
      distance = nextX;
      nextX += gapX;
      column += stepX;
    } else {
      distance = nextY;
      nextY += gapY;
      row += stepY;
    }
  }
}
