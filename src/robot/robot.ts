import { distanceBetween, normalizeAngle, type Pose } from "../shared/geometry.ts";
import { addBorder, cellAt, cellCenter, cellIndex, type GridShape } from "../shared/grid.ts";
import { TICK_SECONDS, type DriveCommand, type SensorReadings } from "../shared/robotInterface.ts";
import { DriveSpace } from "./driveSpace.ts";
import { EmergencyStop } from "./emergencyStop.ts";
import { Frontiers } from "./frontiers.ts";
import { findCellsNearWalls } from "./landmarks.ts";
import { OccupancyMap } from "./occupancyMap.ts";
import { followPath } from "./pathFollower.ts";
import { findCheapest, findPath, type Path } from "./pathPlanner.ts";
import type { PositionEstimator } from "./positionEstimator.ts";
import { TouchMemory } from "./touchMemory.ts";
import { SelfCorrectingEstimator } from "./selfCorrectingEstimator.ts";

export type RobotStatus = "looking around" | "exploring" | "checking its map" | "finished";

const STAND_STILL: DriveCommand = { speed: 0, turnRate: 0 };
/** Extra map around the plot, in cells. A lost robot may believe it is outside. */
const MAP_BORDER = { columns: 16, rows: 12 };
/** Look around briefly before the first decision. */
const LOOK_AROUND_TICKS = 10;
/** Make a fresh plan 4 times per second. */
const TICKS_BETWEEN_PLANS = 5;
/** How long to stare at a frontier, or be stuck on the way to it, before giving up on it. */
const PATIENCE_AT_GOAL = 0.5;
const PATIENCE_WHEN_STUCK = 4;
/** One failed plan can be bad luck. Only finish after finding nothing for this long. */
const PATIENCE_BEFORE_FINISHING = 2;
/** Finish after this many goals in a row that showed almost nothing new. A lost robot could go on forever. */
const MAX_FRUITLESS_GOALS = 60;
/** Fewer newly seen cells than this count as "almost nothing". */
const FRUITLESS_CELLS = 10;
/** A breadcrumb stands for all the scans around it, so it counts this many times. */
const VOTES_PER_BREADCRUMB = 5;
/** How many breadcrumbs the robot adds to a new map in one tick. */
const BREADCRUMBS_PER_TICK = 40;
/** Corrections below this many metres are less than one cell, so most of the old map still fits. */
const SMALL_CORRECTION = 0.08;
/** Turning all the way around to a goal is as unattractive as driving this many extra cells. */
const TURN_AROUND_COST = 20;
/** Before finishing, go back to a well-known place if the robot is less sure than this about its position, in metres. */
const UNSURE = 0.07;
/** It may stop once it is this sure again. Only places it is this sure about are worth going back to. */
const SURE = 0.045;
/** Never drive further than this to check the map, in cells, and never more often than this. */
const MAX_CHECK_DISTANCE = 200;
const MAX_CHECK_LAPS = 2;
/** On the way back, stay this close to walls, in cells. Without walls in view it would only get more lost. */
const WALLS_IN_VIEW = 30;
/** After touching something, first move away a little. Not far: there may be glass on the other side too. */
const BACK_OFF_TICKS = 3;
const BACK_OFF_SPEED = 0.3;
/** After this many bumps in one place, backing off isn't enough: turn away from everything it touched there. */
const BUMPS_BEFORE_TURNING = 3;
const TURN_AWAY_RATE = 2;
/** Close enough to the direction it wants to turn to, in radians. */
const TURNED_AWAY = 0.1;
/** After this many bumps without getting further than this, in metres, it is trapped and gives up. */
const MAX_BUMPS_IN_PLACE = 12;
const IN_PLACE = 0.15;
/** When the reflex blocks the way for this long, move to the roomiest spot nearby and retry. */
const PATIENCE_WHEN_BLOCKED = 0.5;

/** A map that is being drawn again, a few breadcrumbs per tick. */
interface NewMap {
  map: OccupancyMap;
  crumbsDrawn: number;
  isSmallCorrection: boolean;
}

/**
 * The robot's brain. Twenty times per second it senses, thinks and acts.
 * It knows only its sensor readings, never the real building.
 */
export class Robot {
  map: OccupancyMap;
  readonly estimator: PositionEstimator;
  /** Where the robot believes it is. */
  pose: Pose;
  status: RobotStatus = "looking around";
  path: Path | null = null;
  emergencyStops = 0;

  private correctionsOnMap = 0;
  /** While set, the robot is drawing a new map from its corrected breadcrumbs. */
  private newMap: NewMap | null = null;
  private readonly ignoredFrontiers = new Set<number>();
  private space: DriveSpace;
  private ticks = 0;
  private readonly reflex = new EmergencyStop();
  private blockedTicks = 0;
  private readonly touches = new TouchMemory();
  private backOffTicks = 0;
  private backOff = STAND_STILL;
  /** The direction out of a corner, while the robot is still turning towards it. */
  private wayOut: number | null = null;
  /** In which directions it touched something around the same place. */
  private bumpsInPlace = { place: { x: 0, y: 0 }, directions: [] as number[] };
  /** While set, the robot makes a small move out of a tight spot. */
  private escapePath: Path | null = null;
  private lastPathTick = 0;
  private fruitlessGoals = 0;
  private knownCellsAtLastGoal = 0;
  private checkLaps = 0;
  /** Where and when the robot last made real progress. Used to notice being stuck. */
  private lastProgress: { pose: Pose; tick: number };

  /** The robot is only told how big the plot is and where it starts. */
  constructor(plot: GridShape, start: Pose, estimator: PositionEstimator = new SelfCorrectingEstimator(start)) {
    this.map = new OccupancyMap(addBorder(plot, MAP_BORDER.columns, MAP_BORDER.rows));
    this.space = new DriveSpace(this.map);
    this.pose = { ...start };
    this.estimator = estimator;
    this.lastProgress = { pose: this.pose, tick: 0 };
  }

  /** One tick: sensor readings in, drive command out. */
  think(readings: SensorReadings): DriveCommand {
    this.ticks++;
    this.pose = this.estimator.update(readings);
    if (readings.bump !== null && this.backOffTicks === 0 && this.wayOut === null) this.feelObstacle(readings.bump);
    if (this.estimator.corrections > this.correctionsOnMap && !this.newMap) this.startNewMap();
    if (this.newMap && !this.continueNewMap(this.newMap, readings)) return STAND_STILL;
    this.map.addScan(this.pose, readings.scan);

    if (this.status === "finished" || this.ticks < LOOK_AROUND_TICKS) return STAND_STILL;
    if (this.ticks % TICKS_BETWEEN_PLANS === 0) this.plan();
    if (this.wayOut !== null) return this.applyReflex(this.turnTowards(this.wayOut), readings);
    if (this.backOffTicks > 0) {
      this.backOffTicks--;
      return this.applyReflex(this.backOff, readings);
    }
    if (!this.path) return STAND_STILL;

    if (this.escapePath && this.hasArrived(this.escapePath)) this.escapePath = null;
    const command = followPath(this.escapePath ?? this.path, this.pose, this.space);
    return this.applyReflex(command, readings);
  }

  /** Call this when the building changed after the robot had finished. */
  lookAgain(): void {
    this.status = "looking around";
    this.lastPathTick = this.ticks;
    this.fruitlessGoals = 0;
    this.checkLaps = 0;
    this.ignoredFrontiers.clear();
    // The glass may be gone, and the laser can't tell.
    this.touches.forget();
    this.bumpsInPlace.directions = [];
    this.wayOut = null;
    this.map.removeGlass();
  }

  /** The laser said the way was free, but something is there. It must be glass. */
  private feelObstacle(direction: number): void {
    this.touches.add(this.pose, direction, this.estimator.breadcrumbs.at(-1));
    this.touches.drawOn(this.map);
    if (distanceBetween(this.pose, this.bumpsInPlace.place) > IN_PLACE) this.bumpsInPlace = { place: this.pose, directions: [] };
    this.bumpsInPlace.directions.push(this.pose.heading + direction);
    this.backOffTicks = BACK_OFF_TICKS;
    const isInFront = Math.abs(direction) < Math.PI / 2;
    this.backOff = { speed: isInFront ? -BACK_OFF_SPEED : BACK_OFF_SPEED, turnRate: 0 };
    this.escapePath = null; // it was planned without knowing about this obstacle
    if (this.bumpsInPlace.directions.length >= BUMPS_BEFORE_TURNING) this.wayOut = awayFrom(this.bumpsInPlace.directions);
  }

  /** Turns on the spot. Once it faces the way out, it drives a little that way. */
  private turnTowards(heading: number): DriveCommand {
    const turn = normalizeAngle(heading - this.pose.heading);
    if (Math.abs(turn) > TURNED_AWAY) return { speed: 0, turnRate: Math.sign(turn) * TURN_AWAY_RATE };
    this.wayOut = null;
    this.backOff = { speed: BACK_OFF_SPEED, turnRate: 0 };
    return this.backOff;
  }

  /** The robot now knows better where it was, so it draws the whole map again. */
  private startNewMap(): void {
    this.newMap = {
      map: new OccupancyMap(this.map.shape),
      crumbsDrawn: 0,
      isSmallCorrection: this.estimator.correctionSize < SMALL_CORRECTION,
    };
    this.correctionsOnMap = this.estimator.corrections;
  }

  /**
   * Draws a part of the new map. The robot stands still until it is done, because its old
   * map no longer fits. Doing it all in one tick would freeze the website for a moment.
   */
  private continueNewMap(job: NewMap, { scan }: SensorReadings): boolean {
    const { breadcrumbs } = this.estimator;
    const end = Math.min(job.crumbsDrawn + BREADCRUMBS_PER_TICK, breadcrumbs.length);
    for (; job.crumbsDrawn < end; job.crumbsDrawn++) {
      const crumb = breadcrumbs[job.crumbsDrawn];
      job.map.addScan(crumb.pose, crumb.scan, VOTES_PER_BREADCRUMB);
    }
    if (job.crumbsDrawn < breadcrumbs.length) return false;

    job.map.addScan(this.pose, scan, VOTES_PER_BREADCRUMB);
    if (job.isSmallCorrection) {
      // Breadcrumbs miss a few spots that were only seen in between. Don't go back for those.
      job.map.fillGapsFrom(this.map);
    } else {
      // Everything the robot remembers about cells has moved.
      this.ignoredFrontiers.clear();
    }
    this.touches.drawOn(job.map);
    this.knownCellsAtLastGoal += job.map.knownCells - this.map.knownCells;
    this.escapePath = null;
    this.map = job.map;
    this.newMap = null;
    if (this.path) this.plan();
    return true;
  }

  private applyReflex(command: DriveCommand, { scan, wheels }: SensorReadings): DriveCommand {
    const wasActive = this.reflex.isActive;
    const safeCommand = this.reflex.check(command, scan, wheels.distance / TICK_SECONDS);
    if (this.reflex.isActive && !wasActive) this.emergencyStops++;

    this.blockedTicks = this.reflex.isActive ? this.blockedTicks + 1 : 0;
    if (this.blockedTicks * TICK_SECONDS > PATIENCE_WHEN_BLOCKED) {
      this.escapePath = this.escapePath ? null : [this.space.roomiestCellNear(this.currentCell())];
      this.blockedTicks = 0;
    }
    return safeCommand;
  }

  private hasArrived(path: Path): boolean {
    return distanceBetween(this.pose, this.space.spotIn(path[path.length - 1])) < 0.01;
  }

  private currentCell(): number {
    return this.cellOf(this.pose);
  }

  /** The cell at a position. If the robot believes it left the map, the closest cell on it. */
  private cellOf(position: Pose): number {
    const { shape } = this.map;
    const { column, row } = cellAt(shape, position);
    const clamp = (value: number, count: number) => Math.max(0, Math.min(count - 1, value));
    return cellIndex(shape, clamp(column, shape.columns), clamp(row, shape.rows));
  }

  /** Decides where to go and how to get there. */
  private plan(): void {
    if (this.bumpsInPlace.directions.length >= MAX_BUMPS_IN_PLACE) {
      this.path = null;
      this.status = "finished";
      return;
    }
    this.space = new DriveSpace(this.map);
    const here = this.currentCell();
    const pathToUnknown = this.planExploring(here);
    if (pathToUnknown) {
      this.path = pathToUnknown;
      this.status = "exploring";
      this.lastPathTick = this.ticks;
      return;
    }

    const isPatient = (this.ticks - this.lastPathTick) * TICK_SECONDS <= PATIENCE_BEFORE_FINISHING;
    this.path = isPatient ? null : this.planCheckLap(here);
    if (!isPatient) this.status = this.path ? "checking its map" : "finished";
  }

  /** A path to the best spot for seeing something new, or null if there is nothing left. */
  private planExploring(here: number): Path | null {
    let frontiers = new Frontiers(this.map, this.ignoredFrontiers);
    const isChecking = this.status === "checking its map";
    const goal = isChecking ? undefined : this.path?.at(-1);
    if (goal !== undefined && this.hasLostPatience(here, goal)) {
      for (const cell of frontiers.visibleFrom(goal)) this.ignoredFrontiers.add(cell);
      frontiers = new Frontiers(this.map, this.ignoredFrontiers);
      this.lastProgress = { pose: this.pose, tick: this.ticks };
    }

    // Keep the current goal while there is still something to see, to avoid zigzagging.
    const isGoalStillUseful = goal !== undefined && frontiers.isGoodViewpoint(goal);
    const path = isGoalStillUseful ? findPath(this.space, here, goal) : null;
    if (path) return path;

    if (!isChecking) this.countFruitlessGoals();
    if (this.fruitlessGoals >= MAX_FRUITLESS_GOALS) return null;
    return findCheapest(this.space, here, (index) =>
      frontiers.isGoodViewpoint(index) ? this.costOfTurningTo(index) : null,
    );
  }

  /**
   * Everything is explored. But if the robot is unsure about its position, it goes back to a
   * place it knows well. Recognizing that place corrects its map. Returns null when that is
   * not needed, not possible, or done.
   */
  private planCheckLap(here: number): Path | null {
    const isChecking = this.status === "checking its map";
    if (this.estimator.estimateDoubt() < (isChecking ? SURE : UNSURE)) return null;
    if (isChecking) {
      const goal = this.path?.at(-1);
      if (goal === undefined || goal === here || this.hasLostPatience(here, goal)) return null;
    } else {
      if (this.checkLaps === MAX_CHECK_LAPS) return null;
      this.checkLaps++;
      this.fruitlessGoals = 0;
      this.lastProgress = { pose: this.pose, tick: this.ticks };
    }

    const surePlaces = new Set(this.estimator.findSurePlaces(SURE).map((place) => this.cellOf(place)));
    const isNearWall = findCellsNearWalls(this.map, WALLS_IN_VIEW);
    const path = findCheapest(
      this.space,
      here,
      (index) => (surePlaces.has(index) ? 0 : null),
      (index) => isNearWall[index] === 1,
    );
    return path && path.length <= MAX_CHECK_DISTANCE ? path : null;
  }

  /** Without this cost, the robot keeps turning back for tiny corners that are just a bit closer. */
  private costOfTurningTo(index: number): number {
    const { x, y } = cellCenter(this.map.shape, index);
    const turn = normalizeAngle(Math.atan2(y - this.pose.y, x - this.pose.x) - this.pose.heading);
    return (TURN_AROUND_COST * Math.abs(turn)) / Math.PI;
  }

  /** Called whenever the robot needs a new goal: did the last one teach it anything? */
  private countFruitlessGoals(): void {
    const newCells = this.map.knownCells - this.knownCellsAtLastGoal;
    this.fruitlessGoals = newCells < FRUITLESS_CELLS ? this.fruitlessGoals + 1 : 0;
    this.knownCellsAtLastGoal = this.map.knownCells;
  }

  private hasLostPatience(here: number, goal: number): boolean {
    if (distanceBetween(this.pose, this.lastProgress.pose) > 0.1) {
      this.lastProgress = { pose: this.pose, tick: this.ticks };
    }
    const secondsWithoutProgress = (this.ticks - this.lastProgress.tick) * TICK_SECONDS;
    return secondsWithoutProgress > (here === goal ? PATIENCE_AT_GOAL : PATIENCE_WHEN_STUCK);
  }
}

/** The direction that leads away from all of these directions. */
function awayFrom(directions: number[]): number {
  const x = directions.reduce((sum, direction) => sum + Math.cos(direction), 0);
  const y = directions.reduce((sum, direction) => sum + Math.sin(direction), 0);
  return Math.atan2(-y, -x);
}
