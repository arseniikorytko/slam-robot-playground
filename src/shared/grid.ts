import type { Point } from "./geometry.ts";

/** The size of a grid of square cells. Cells are stored row by row in one flat array. */
export interface GridShape {
  columns: number;
  rows: number;
  /** Side of one square cell, in metres. */
  cellSize: number;
  /** How many cells lie to the left of x = 0 and above y = 0. */
  borderColumns: number;
  borderRows: number;
}

export interface Cell {
  column: number;
  row: number;
}

/** The same grid with extra cells on every side. Positions in metres keep their meaning. */
export function addBorder(shape: GridShape, columns: number, rows: number): GridShape {
  return {
    ...shape,
    columns: shape.columns + 2 * columns,
    rows: shape.rows + 2 * rows,
    borderColumns: shape.borderColumns + columns,
    borderRows: shape.borderRows + rows,
  };
}

/** Where a column begins, in metres. */
export function leftOf(shape: GridShape, column: number): number {
  return (column - shape.borderColumns) * shape.cellSize;
}

/** Where a row begins, in metres. */
export function topOf(shape: GridShape, row: number): number {
  return (row - shape.borderRows) * shape.cellSize;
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
    column: Math.floor(point.x / shape.cellSize) + shape.borderColumns,
    row: Math.floor(point.y / shape.cellSize) + shape.borderRows,
  };
}

export function cellCenter(shape: GridShape, index: number): Point {
  const { column, row } = cellFromIndex(shape, index);
  return { x: leftOf(shape, column + 0.5), y: topOf(shape, row + 0.5) };
}

/** Distance from a point to the closest spot of a square cell. */
export function distanceToCell(shape: GridShape, column: number, row: number, x: number, y: number): number {
  const dx = Math.max(leftOf(shape, column) - x, 0, x - leftOf(shape, column + 1));
  const dy = Math.max(topOf(shape, row) - y, 0, y - topOf(shape, row + 1));
  return Math.hypot(dx, dy);
}
