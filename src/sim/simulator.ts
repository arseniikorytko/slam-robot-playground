import { applyMotion, normalizeAngle, type Motion, type Point, type Pose } from "../shared/geometry.ts";
import { createRandom, type Random } from "../shared/random.ts";
import { MAX_ACCELERATION, TICK_SECONDS, type DriveCommand, type SensorReadings } from "../shared/robotInterface.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { findContact, GLASS, type Building, type Contact } from "./building.ts";
import { scanWithLaser } from "./laser.ts";
import { WheelSensors } from "./wheelSensors.ts";

/** The robot drove into something. */
export interface Collision extends Point {
  time: number;
}

/** Laser and wheels each get their own random numbers, so changing one doesn't affect the other. */
const WHEEL_SEED_OFFSET = 1_000_003;

/** The real world: it moves the robot's body, notices collisions and produces sensor readings. */
export class Simulator {
  readonly building: Building;
  /** Driving into a wall. The robot could have seen it, so this should never happen. */
  readonly crashes: Collision[] = [];
  /** Touching glass. The robot has no other way to find it. */
  readonly bumps: Collision[] = [];
  /** Where the robot really is. The robot itself never sees this. */
  truePose: Pose;
  time = 0;
  distanceDriven = 0;

  readonly wheels: WheelSensors;

  private readonly laserRandom: Random;
  private speed = 0;
  private lastMotion: Motion = { distance: 0, turn: 0 };
  private contact: Contact | null = null;

  constructor(building: Building, seed: number, wheelSlip = 0) {
    this.building = building;
    this.laserRandom = createRandom(seed);
    this.wheels = new WheelSensors(wheelSlip, createRandom(seed + WHEEL_SEED_OFFSET));
    this.truePose = { ...building.robotStart };
  }

  readSensors(): SensorReadings {
    return {
      scan: scanWithLaser(this.building, this.truePose, this.laserRandom),
      wheels: this.wheels.read(this.lastMotion),
      bump: this.contact && this.directionTo(this.contact),
    };
  }

  /** Lets one tick of time pass while the robot follows its command. */
  move(command: DriveCommand): void {
    const maxChange = MAX_ACCELERATION * TICK_SECONDS;
    const change = Math.max(-maxChange, Math.min(maxChange, command.speed - this.speed));
    this.speed += change;

    const motion = { distance: this.speed * TICK_SECONDS, turn: command.turnRate * TICK_SECONDS };
    const contact = this.findContactAfter(motion);
    if (contact) {
      // Roll up to the obstacle. It holds the robot in place, but turning on the spot still works.
      motion.distance = this.distanceUntilContact(motion);
      this.speed = 0;
      const collisions = contact.material === GLASS ? this.bumps : this.crashes;
      if (!this.contact) collisions.push({ time: this.time, x: contact.x, y: contact.y });
    }
    this.contact = contact;

    this.truePose = applyMotion(this.truePose, motion);
    this.lastMotion = motion;
    this.distanceDriven += Math.abs(motion.distance);
    this.time += TICK_SECONDS;
  }

  private findContactAfter(motion: Motion): Contact | null {
    const { x, y } = applyMotion(this.truePose, motion);
    return findContact(this.building, x, y, ROBOT_RADIUS);
  }

  /** How much of this movement is possible? Halves the uncertainty a few times, to well below 1 mm. */
  private distanceUntilContact({ distance, turn }: Motion): number {
    let free = 0;
    let blocked = distance;
    for (let i = 0; i < 8; i++) {
      const middle = (free + blocked) / 2;
      if (this.findContactAfter({ distance: middle, turn })) blocked = middle;
      else free = middle;
    }
    return free;
  }

  private directionTo({ x, y }: Point): number {
    return normalizeAngle(Math.atan2(y - this.truePose.y, x - this.truePose.x) - this.truePose.heading);
  }
}
