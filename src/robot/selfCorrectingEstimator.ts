import { addRelative, applyMotion, distanceBetween, relativeTo, type Pose } from "../shared/geometry.ts";
import type { SensorReadings } from "../shared/robotInterface.ts";
import { addMatrices, diagonal, invert, type Matrix3 } from "./matrix3.ts";
import { relaxLinks, stretchOf, type Link } from "./poseGraph.ts";
import type { Breadcrumb, PositionEstimator } from "./positionEstimator.ts";
import { PriorityQueue } from "./priorityQueue.ts";
import { matchScans } from "./scanMatcher.ts";
import { ScanOutline } from "./scanOutline.ts";

/** Drop a breadcrumb after driving this far (metres) or turning this much (radians). */
const CRUMB_DISTANCE = 0.5;
const CRUMB_TURN = 0.5;
/** Between two breadcrumbs the wheels can only be this wrong. */
const STEP_AREA = { distance: 0.12, angle: 0.35 };

/** The newest breadcrumbs are no "old place": the robot was there a moment ago. */
const RECENT_CRUMBS = 8;
/** Scans taken further apart than this show too little of the same walls. */
const VIEW_DISTANCE = 1.5;
const MAX_PLACES_TO_COMPARE = 3;
/** Recognizing a place teaches nothing if the robot is already this sure about it, in metres. */
const MIN_DOUBT = 0.03;
/** Always search at least this far around the guess, and never further than the maximum. */
const MIN_SEARCH = 0.1;
const MAX_SEARCH = 1.5;
const SEARCH_ANGLE = 0.2;
/** A small heading error becomes a large position error further on. Typical distance in metres. */
const HEADING_LEVER = 5;
/** Smaller disagreements are just laser noise and not worth correcting the path for. */
const STRETCH_DISTANCE = 0.01;
const STRETCH_TURN = 0.005;
/** Only call it a correction, and redraw the map, if a breadcrumb moved this far or turned this much. */
const NOTICEABLE_MOVE = 0.015;
const NOTICEABLE_TURN = 0.005;

/** If a recognized place still doesn't fit after correcting the path, it was a mistake. In metres. */
const CONTRADICTION = 0.1;

/** A breadcrumb, plus what is needed to recognize its place later. */
interface Place extends Breadcrumb {
  outline: ScanOutline;
}

/**
 * Knows where it is by looking, not only by counting wheel turns. It drops breadcrumbs
 * and compares each one with the breadcrumb before it. When it recognizes an older
 * place, it corrects its whole path. (This is known as graph SLAM.)
 */
export class SelfCorrectingEstimator implements PositionEstimator {
  corrections = 0;
  correctionSize = 0;
  recognized: Link[] = [];

  private places: Place[] = [];
  /** From every breadcrumb to the next one. */
  private readonly steps: Link[] = [];
  private readonly start: Pose;
  /** The movement since the last breadcrumb, according to the wheels. */
  private sinceLast: Pose = { x: 0, y: 0, heading: 0 };
  private drivenSinceLast = 0;
  /** Where the breadcrumbs were when the map was last redrawn. */
  private posesOnMap: Pose[] = [];

  constructor(start: Pose) {
    this.start = { ...start };
  }

  get breadcrumbs(): readonly Breadcrumb[] {
    return this.places;
  }

  update({ scan, wheels }: SensorReadings): Pose {
    const last = this.places.at(-1);
    if (!last) {
      this.addPlace({ pose: this.start, scan, outline: new ScanOutline(scan) });
      return this.start;
    }

    this.sinceLast = applyMotion(this.sinceLast, wheels);
    this.drivenSinceLast += Math.abs(wheels.distance);
    if (this.drivenSinceLast < CRUMB_DISTANCE && Math.abs(this.sinceLast.heading) < CRUMB_TURN) {
      return addRelative(last.pose, this.sinceLast);
    }

    const outline = new ScanOutline(scan);
    const link = this.linkToLast(last, outline);
    this.steps.push(link);
    this.addPlace({ pose: addRelative(last.pose, link.step), scan, outline });
    if (this.recognizePlaces()) this.straightenPath();
    return this.places[this.places.length - 1].pose;
  }

  /** Only the start is known exactly, so doubt is always measured from there. */
  estimateDoubt(): number {
    return this.uncertaintiesFrom(0)[this.places.length - 1];
  }

  findSurePlaces(maxDoubt: number): Pose[] {
    const doubts = this.uncertaintiesFrom(0);
    return this.places.filter((_, i) => doubts[i] < maxDoubt).map((place) => place.pose);
  }

  private addPlace(place: Place): void {
    this.places.push(place);
    this.posesOnMap.push(place.pose);
    this.sinceLast = { x: 0, y: 0, heading: 0 };
    this.drivenSinceLast = 0;
  }

  /** How did the robot move since the last breadcrumb? Uses the wheels and both laser scans. */
  private linkToLast(last: Place, outline: ScanOutline): Link {
    const wheels = {
      step: this.sinceLast,
      certainty: certaintyOfWheels(this.drivenSinceLast, this.sinceLast.heading),
    };
    const match = matchScans(last.outline, outline, this.sinceLast, STEP_AREA, wheels);
    const from = this.places.length - 1;
    return { from, to: from + 1, ...(match ?? wheels) };
  }

  /** Compares the newest breadcrumb with older ones close by. Returns true if the path needs correcting. */
  private recognizePlaces(): boolean {
    const newest = this.places.length - 1;
    const here = this.places[newest];
    const uncertainties = this.uncertaintiesFrom(newest);

    let isStretched = false;
    const searchDistance = (index: number) => Math.min(MAX_SEARCH, MIN_SEARCH + 2 * uncertainties[index]);
    const isUseful = (index: number) =>
      index < newest - RECENT_CRUMBS &&
      uncertainties[index] > MIN_DOUBT &&
      canSee(this.places[index], here.pose, searchDistance(index));
    for (const index of this.placesNear(here.pose, isUseful)) {
      const old = this.places[index];
      const distance = searchDistance(index);
      const guess = relativeTo(old.pose, here.pose);
      const match = matchScans(old.outline, here.outline, guess, { distance, angle: SEARCH_ANGLE });
      if (!match) continue;
      const link = { from: index, to: newest, ...match };
      this.recognized.push(link);
      const [dx, dy, turn] = stretchOf(link, this.places.map((place) => place.pose));
      if (Math.hypot(dx, dy) > STRETCH_DISTANCE || Math.abs(turn) > STRETCH_TURN) isStretched = true;
    }
    return isStretched;
  }

  /**
   * How unsure is the robot about its position compared to each breadcrumb, in metres?
   * Follows the links, because every link adds a little doubt. A recognized place is a
   * shortcut with less doubt. (This is Dijkstra's algorithm.)
   */
  private uncertaintiesFrom(start: number): number[] {
    const neighbours: { index: number; variance: number }[][] = this.places.map(() => []);
    for (const link of [...this.steps, ...this.recognized]) {
      const variance = varianceOf(link);
      neighbours[link.from].push({ index: link.to, variance });
      neighbours[link.to].push({ index: link.from, variance });
    }

    const variances = this.places.map(() => Infinity);
    const queue = new PriorityQueue();
    variances[start] = 0;
    queue.push(start, 0);
    while (queue.size > 0) {
      const current = queue.pop();
      for (const { index, variance } of neighbours[current]) {
        const total = variances[current] + variance;
        if (total >= variances[index]) continue;
        variances[index] = total;
        queue.push(index, total);
      }
    }
    return variances.map(Math.sqrt);
  }

  /** The closest useful breadcrumbs, leaving out direct neighbours of ones already chosen. */
  private placesNear(pose: Pose, isUseful: (index: number) => boolean): number[] {
    const nearby: { index: number; distance: number }[] = [];
    for (let index = 0; index < this.places.length; index++) {
      const distance = distanceBetween(this.places[index].pose, pose);
      if (distance < VIEW_DISTANCE && isUseful(index)) nearby.push({ index, distance });
    }
    nearby.sort((a, b) => a.distance - b.distance);

    const chosen: number[] = [];
    for (const { index } of nearby) {
      if (chosen.length === MAX_PLACES_TO_COMPARE) break;
      if (chosen.every((other) => Math.abs(other - index) > 2)) chosen.push(index);
    }
    return chosen;
  }

  /** The recognized place that fits worst, if it is far enough off to be a mistake. */
  private findContradiction(poses: Pose[]): Link | null {
    let worst: Link | null = null;
    let largest = CONTRADICTION;
    for (const link of this.recognized) {
      const [dx, dy] = stretchOf(link, poses);
      if (Math.hypot(dx, dy) < largest) continue;
      worst = link;
      largest = Math.hypot(dx, dy);
    }
    return worst;
  }

  private straightenPath(): void {
    const before = this.places.map((place) => place.pose);
    let poses = relaxLinks(before, [...this.steps, ...this.recognized]);
    // One wrong link also stretches good ones, so only remove the worst and look again.
    for (let worst = this.findContradiction(poses); worst; worst = this.findContradiction(poses)) {
      this.recognized = this.recognized.filter((link) => link !== worst);
      poses = relaxLinks(before, [...this.steps, ...this.recognized]);
    }
    this.places.forEach((place, i) => (place.pose = poses[i]));

    const moves = poses.map((pose, i) => distanceBetween(pose, this.posesOnMap[i]));
    const turns = poses.map((pose, i) => Math.abs(relativeTo(pose, this.posesOnMap[i]).heading));
    const largestMove = Math.max(...moves);
    if (largestMove > NOTICEABLE_MOVE || Math.max(...turns) > NOTICEABLE_TURN) {
      this.correctionSize = largestMove;
      this.posesOnMap = poses;
      this.corrections++;
    }
  }
}

/** Could the laser at an old place see this position? If a wall was in between, the views don't match anyway. */
function canSee({ pose, outline }: Place, position: Pose, tolerance: number): boolean {
  const { x, y } = relativeTo(pose, position);
  return Math.hypot(x, y) < outline.distances[outline.beamTowards(Math.atan2(y, x))] + tolerance;
}

/**
 * The robot doesn't know how slippery the floor is. But over a short distance even bad
 * wheels are quite precise, and trusting them keeps laser noise out of the map.
 */
function certaintyOfWheels(distance: number, turn: number): Matrix3 {
  const position = 0.002 + 0.015 * distance;
  const heading = 0.002 + 0.04 * distance + 0.01 * Math.abs(turn);
  return diagonal(1 / position ** 2, 1 / position ** 2, 1 / heading ** 2);
}

/** How much doubt a link adds, as a variance in square metres. */
function varianceOf({ certainty }: Link): number {
  const variances = invert(addMatrices(certainty, diagonal(1, 1, 1)));
  return Math.max(variances[0], variances[4]) + variances[8] * HEADING_LEVER ** 2;
}
