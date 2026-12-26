import { cellCount, cellFromIndex, cellIndex, isInside } from "../shared/grid.ts";
import { walkRay } from "../shared/raycast.ts";
import { WALL, type Building } from "./building.ts";
import { LASER } from "./laser.ts";

const SIDES = [
  { dx: 1, dy: 0 },
  { dx: -1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 0, dy: -1 },
];
/** Look at a spot this far in front of the wall, in cells, so the ray doesn't scrape along it. */
const IN_FRONT = 0.05;

/**
 * All wall cells with a side that the laser can hit from somewhere the robot can stand.
 * The insides of thick walls and sealed-off places are not among them.
 */
export function findVisibleWalls(building: Building, canStand: ReadonlySet<number>): Set<number> {
  const { shape, walls } = building;
  const connected = findConnectedFloor(building, canStand);
  const visible = new Set<number>();

  for (let index = 0; index < cellCount(shape); index++) {
    if (walls[index] !== WALL) continue;
    const { column, row } = cellFromIndex(shape, index);
    const isVisible = SIDES.some(({ dx, dy }) => {
      if (!isInside(shape, column + dx, row + dy)) return false;
      if (!connected.has(cellIndex(shape, column + dx, row + dy))) return false;
      return canBeSeen(building, canStand, column, row, dx, dy);
    });
    if (isVisible) visible.add(index);
  }
  return visible;
}

/** Is there a place to stand with a clear view of this side of the wall? Tries close places first. */
function canBeSeen(
  building: Building,
  canStand: ReadonlySet<number>,
  column: number,
  row: number,
  sideX: number,
  sideY: number,
): boolean {
  const { shape } = building;
  const x = (column + 0.5 + sideX * (0.5 + IN_FRONT)) * shape.cellSize;
  const y = (row + 0.5 + sideY * (0.5 + IN_FRONT)) * shape.cellSize;
  return OFFSETS_BY_DISTANCE.some(({ dx, dy }) => {
    const isInFront = dx * sideX + dy * sideY > 0;
    if (!isInFront || !isInside(shape, column + dx, row + dy)) return false;
    if (!canStand.has(cellIndex(shape, column + dx, row + dy))) return false;
    return isViewClear(building, x, y, (column + dx + 0.5) * shape.cellSize, (row + dy + 0.5) * shape.cellSize);
  });
}

function isViewClear(building: Building, x: number, y: number, eyeX: number, eyeY: number): boolean {
  const distance = Math.hypot(eyeX - x, eyeY - y);
  if (distance > LASER.maxRange) return false;
  let isClear = true;
  walkRay(building.shape, x, y, Math.atan2(eyeY - y, eyeX - x), distance, (index) => {
    isClear = building.walls[index] !== WALL;
    return !isClear;
  });
  return isClear;
}

/** Floor that is joined to where the robot can stand, also through gaps too narrow for it. A quick first check. */
function findConnectedFloor({ shape, walls }: Building, canStand: ReadonlySet<number>): Set<number> {
  const connected = new Set(canStand); // a Set can grow while we loop over it
  for (const index of connected) {
    const { column, row } = cellFromIndex(shape, index);
    for (const { dx, dy } of SIDES) {
      if (!isInside(shape, column + dx, row + dy)) continue;
      const next = cellIndex(shape, column + dx, row + dy);
      if (walls[next] !== WALL) connected.add(next);
    }
  }
  return connected;
}

/** Every step within laser range, closest first. */
const OFFSETS_BY_DISTANCE = listOffsets(40);

function listOffsets(reach: number): { dx: number; dy: number }[] {
  const offsets: { dx: number; dy: number }[] = [];
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (Math.hypot(dx, dy) <= reach) offsets.push({ dx, dy });
    }
  }
  return offsets.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
}
