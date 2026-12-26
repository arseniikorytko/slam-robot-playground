import { distanceBetween, type Pose } from "../shared/geometry.ts";
import { cellAt, cellCenter, cellIndex, type GridShape } from "../shared/grid.ts";
import { TICK_SECONDS, type DriveCommand, type SensorReadings } from "../shared/robotInterface.ts";
import { DriveSpace } from "./driveSpace.ts";
import { EmergencyStop } from "./emergencyStop.ts";
import { Frontiers } from "./frontiers.ts";
import { OccupancyMap } from "./occupancyMap.ts";
import { followPath } from "./pathFollower.ts";
import { findNearest, findPath, type Path } from "./pathPlanner.ts";
import { WheelEstimator, type PositionEstimator } from "./positionEstimator.ts";

export type RobotStatus = "looking around" | "exploring" | "finished";

const STAND_STILL: DriveCommand = { speed: 0, turnRate: 0 };
/** Look around briefly before the first decision. */
const LOOK_AROUND_TICKS = 10;
/** Make a fresh plan 4 times per second. */
const TICKS_BETWEEN_PLANS = 5;
/** How long to stare at a frontier, or be stuck on the way to it, before giving up on it. */
const PATIENCE_AT_GOAL = 0.5;
const PATIENCE_WHEN_STUCK = 4;
/** One failed plan can be bad luck. Only finish after finding nothing for this long. */
const PATIENCE_BEFORE_FINISHING = 2;
/** When the reflex blocks the way for this long, move to the middle of the free space and retry. */
const PATIENCE_WHEN_BLOCKED = 0.5;

/**
 * The robot's brain. Twenty times per second it senses, thinks and acts.
 * It knows only its sensor readings, never the real building.
 */
export class Robot {
  readonly map: OccupancyMap;
  /** Where the robot believes it is. */
  pose: Pose;
  status: RobotStatus = "looking around";
  path: Path | null = null;
  emergencyStops = 0;

  private readonly estimator: PositionEstimator;
  private readonly ignoredFrontiers = new Set<number>();
  private space: DriveSpace;
  private ticks = 0;
  private readonly reflex = new EmergencyStop();
  private blockedTicks = 0;
  /** While set, the robot makes a small move out of a tight spot. */
  private escapePath: Path | null = null;
  private lastPathTick = 0;
  /** Where and when the robot last made real progress. Used to notice being stuck. */
  private lastProgress: { pose: Pose; tick: number };

  constructor(shape: GridShape, start: Pose, estimator: PositionEstimator = new WheelEstimator(start)) {
    this.map = new OccupancyMap(shape);
    this.space = new DriveSpace(this.map);
    this.pose = { ...start };
    this.estimator = estimator;
    this.lastProgress = { pose: this.pose, tick: 0 };
  }

  /** One tick: sensor readings in, drive command out. */
  think(readings: SensorReadings): DriveCommand {
    this.ticks++;
    this.pose = this.estimator.update(readings);
    this.map.addScan(this.pose, readings.scan);

    if (this.status === "finished" || this.ticks < LOOK_AROUND_TICKS) return STAND_STILL;
    if (this.ticks % TICKS_BETWEEN_PLANS === 0) this.plan();
    if (!this.path) return STAND_STILL;

    if (this.escapePath && this.hasArrived(this.escapePath)) this.escapePath = null;
    const command = followPath(this.escapePath ?? this.path, this.pose, this.space);
    return this.applyReflex(command, readings);
  }

  /** Call this when the building changed after the robot had finished. */
  lookAgain(): void {
    this.status = "looking around";
    this.lastPathTick = this.ticks;
    this.ignoredFrontiers.clear();
  }

  private applyReflex(command: DriveCommand, { scan, wheels }: SensorReadings): DriveCommand {
    const wasActive = this.reflex.isActive;
    const safeCommand = this.reflex.check(command, scan, wheels.distance / TICK_SECONDS);
    if (this.reflex.isActive && !wasActive) this.emergencyStops++;

    this.blockedTicks = this.reflex.isActive ? this.blockedTicks + 1 : 0;
    if (this.blockedTicks * TICK_SECONDS > PATIENCE_WHEN_BLOCKED) {
      this.escapePath = this.escapePath ? null : this.planEscape();
      this.blockedTicks = 0;
    }
    return safeCommand;
  }

  /** The middle of this cell if the robot fits there, otherwise the first step away from the wall. */
  private planEscape(): Path | null {
    const here = this.currentCell();
    return this.space.isDrivable(here) ? [here] : (this.path?.slice(0, 2) ?? null);
  }

  private hasArrived(path: Path): boolean {
    return distanceBetween(this.pose, cellCenter(this.map.shape, path[path.length - 1])) < 0.01;
  }

  private currentCell(): number {
    const { column, row } = cellAt(this.map.shape, this.pose);
    return cellIndex(this.map.shape, column, row);
  }

  /** Decides where to go and how to get there. */
  private plan(): void {
    this.space = new DriveSpace(this.map);
    const here = this.currentCell();
    let frontiers = new Frontiers(this.map, this.ignoredFrontiers);
    const goal = this.path?.at(-1);
    if (goal !== undefined && this.hasLostPatience(here, goal)) {
      for (const cell of frontiers.visibleFrom(goal)) this.ignoredFrontiers.add(cell);
      frontiers = new Frontiers(this.map, this.ignoredFrontiers);
      this.lastProgress = { pose: this.pose, tick: this.ticks };
    }

    // Keep the current goal while there is still something to see, to avoid zigzagging.
    const isGoalStillUseful = goal !== undefined && frontiers.isGoodViewpoint(goal);
    this.path =
      (isGoalStillUseful ? findPath(this.space, here, goal) : null) ??
      findNearest(this.space, here, (index) => frontiers.isGoodViewpoint(index));

    if (this.path) {
      this.status = "exploring";
      this.lastPathTick = this.ticks;
    } else if ((this.ticks - this.lastPathTick) * TICK_SECONDS > PATIENCE_BEFORE_FINISHING) {
      this.status = "finished";
    }
  }

  private hasLostPatience(here: number, goal: number): boolean {
    if (distanceBetween(this.pose, this.lastProgress.pose) > 0.1) {
      this.lastProgress = { pose: this.pose, tick: this.ticks };
    }
    const secondsWithoutProgress = (this.ticks - this.lastProgress.tick) * TICK_SECONDS;
    return secondsWithoutProgress > (here === goal ? PATIENCE_AT_GOAL : PATIENCE_WHEN_STUCK);
  }
}
