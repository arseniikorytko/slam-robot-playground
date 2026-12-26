import { distanceBetween, normalizeAngle, type Point, type Pose } from "../shared/geometry.ts";
import { TICK_SECONDS } from "../shared/robotInterface.ts";
import type { Building } from "../sim/building.ts";
import { DEFAULT_WHEEL_SLIP, Mission } from "../sim/mission.ts";

/** If the computer can't keep up, slow the robot down instead of freezing the page. */
const MAX_WORK_PER_FRAME_MS = 12;
const TRAIL_SPACING = 0.1;

interface Poses {
  real: Pose;
  believed: Pose;
}

/** Plays a mission on screen: start, pause, speed and smooth movement between ticks. */
export class MissionPlayer {
  mission: Mission;
  isPlaying = false;
  /** 1 is real time, 2 is twice as fast. */
  speed = 1;
  /** Takes effect at the next restart. */
  selfCorrection = true;
  private wheelSlip = DEFAULT_WHEEL_SLIP;
  /** Where the robot believes it has been. */
  trail: Point[] = [];

  private before: Poses;
  private after: Poses;
  /** Simulated seconds that still have to be played. */
  private backlog = 0;

  constructor(building: Building) {
    this.mission = new Mission(building);
    this.before = this.after = this.readPoses();
  }

  restart(building: Building): void {
    this.mission = new Mission(building, { wheelSlip: this.wheelSlip, selfCorrection: this.selfCorrection });
    this.before = this.after = this.readPoses();
    this.isPlaying = false;
    this.trail = [];
    this.backlog = 0;
  }

  /** Works at once, even while the robot is driving. */
  setWheelSlip(slip: number): void {
    this.wheelSlip = slip;
    this.mission.simulator.wheels.slip = slip;
  }

  /** If the robot had already finished, let it check what changed. */
  onBuildingEdited(): void {
    if (!this.mission.isFinished) return;
    this.mission.robot.lookAgain();
    this.isPlaying = true;
  }

  /** Plays the time that passed since the last frame. */
  advance(elapsedSeconds: number): void {
    if (!this.isPlaying) return;
    this.backlog += elapsedSeconds * this.speed;
    const deadline = performance.now() + MAX_WORK_PER_FRAME_MS;

    while (this.backlog >= TICK_SECONDS) {
      this.tick();
      this.backlog -= TICK_SECONDS;
      if (this.mission.isFinished) {
        this.isPlaying = false;
        this.before = this.after;
      }
      if (!this.isPlaying || performance.now() > deadline) this.backlog = 0;
    }
  }

  /** The robot moves in ticks, but the screen is faster. This gives the position in between. */
  get smoothPoses(): Poses {
    const progress = this.backlog / TICK_SECONDS;
    return {
      real: blendPoses(this.before.real, this.after.real, progress),
      believed: blendPoses(this.before.believed, this.after.believed, progress),
    };
  }

  private tick(): void {
    this.mission.tick();
    this.before = this.after;
    this.after = this.readPoses();
    const last = this.trail.at(-1);
    const { believed } = this.before;
    if (!last || distanceBetween(last, believed) > TRAIL_SPACING) this.trail.push(believed);
  }

  private readPoses(): Poses {
    return { real: this.mission.simulator.truePose, believed: this.mission.robot.pose };
  }
}

function blendPoses(from: Pose, to: Pose, progress: number): Pose {
  return {
    x: from.x + (to.x - from.x) * progress,
    y: from.y + (to.y - from.y) * progress,
    heading: from.heading + normalizeAngle(to.heading - from.heading) * progress,
  };
}
