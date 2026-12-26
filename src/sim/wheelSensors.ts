import type { Motion } from "../shared/geometry.ts";
import { randomError, type Random } from "../shared/random.ts";

/** Distance between the left and right wheel, in metres. */
const WHEEL_SPACING = 0.3;
/** The floor changes gradually: how far the robot drives before the slip is completely different. */
const SLIP_CHANGE_DISTANCE = 1;

/**
 * Counts how far each wheel turned. When a wheel slips, it turns more or less
 * than the robot really moves, so the count is wrong. If the two wheels are wrong
 * in different ways, the robot also misjudges how much it turned.
 */
export class WheelSensors {
  /** Typical error of each wheel: 0.01 means 1 cm for every metre. */
  slip: number;
  private readonly random: Random;
  private left = new SlipError();
  private right = new SlipError();

  constructor(slip: number, random: Random) {
    this.slip = slip;
    this.random = random;
  }

  /** Turns the robot's true movement into what the wheels report. */
  read({ distance, turn }: Motion): Motion {
    const left = this.measure(distance - (turn * WHEEL_SPACING) / 2, this.left);
    const right = this.measure(distance + (turn * WHEEL_SPACING) / 2, this.right);
    return { distance: (left + right) / 2, turn: (right - left) / WHEEL_SPACING };
  }

  private measure(trueDistance: number, error: SlipError): number {
    return trueDistance * (1 + this.slip * error.next(Math.abs(trueDistance), this.random));
  }
}

/** A random number, typically around 1 in size, that changes slowly as the wheel rolls. */
class SlipError {
  private value: number | null = null;

  next(distance: number, random: Random): number {
    const keep = Math.exp(-distance / SLIP_CHANGE_DISTANCE);
    const fresh = randomError(random, 1);
    this.value = this.value === null ? fresh : this.value * keep + fresh * Math.sqrt(1 - keep ** 2);
    return this.value;
  }
}
