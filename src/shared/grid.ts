import type { Point } from "./geometry.ts";

/** The size of a grid of square cells. Cells are stored row by row in one flat array. */
export interface GridShape {
  columns: number;
  rows: number;
  /** Side of one square cell, in metres. */
  cellSize: number;
}

export interface Cell {
  column: number;
  row: number;
}

export function cellCount(shape: GridShape): number {
  return shape.columns * shape.rows;
}

export function isInside(shape: GridShape, column: number, row: number): boolean {
  return column >= 0 && row >= 0 && column < shape.columns && row < shape.rows;
}

export function cellIndex(shape: GridShape, column: number, row: number): number {
  return row * shape.columns + column;
}

export function cellFromIndex(shape: GridShape, index: number): Cell {
  return { column: index % shape.columns, row: Math.floor(index / shape.columns) };
}

export function cellAt(shape: GridShape, point: Point): Cell {
  return {
    column: Math.floor(point.x / shape.cellSize),
    row: Math.floor(point.y / shape.cellSize),
  };
}

export function cellCenter(shape: GridShape, index: number): Point {
  const { column, row } = cellFromIndex(shape, index);
  return { x: (column + 0.5) * shape.cellSize, y: (row + 0.5) * shape.cellSize };
}
