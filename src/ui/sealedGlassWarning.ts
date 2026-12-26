import type { Building } from "../sim/building.ts";
import { findWallsHiddenByGlass } from "../sim/hiddenWalls.ts";
import type { Point } from "../shared/geometry.ts";
import { element } from "./dom.ts";

/** Asks for a door when sealed glass hides walls that the robot could never map. */
export class SealedGlassWarning {
  hiddenWalls: ReadonlySet<number> = new Set();
  private readonly message = element("sealed-warning");

  /** Shows or hides the warning. Returns true if the building is fine. */
  check(building: Building, robotPosition: Point): boolean {
    this.hiddenWalls = new Set(findWallsHiddenByGlass(building, robotPosition));
    this.message.hidden = this.hiddenWalls.size === 0;
    return this.message.hidden;
  }

  clear(): void {
    this.hiddenWalls = new Set();
    this.message.hidden = true;
  }
}
