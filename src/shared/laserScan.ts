/** One full turn of the laser. */
export interface LaserScan {
  maxRange: number;
  beams: LaserBeam[];
}

export interface LaserBeam {
  /** Direction compared to where the robot faces: 0 is straight ahead. */
  angle: number;
  /** Measured distance in metres. */
  distance: number;
  /** False if the beam reached its maximum range without hitting anything. */
  hit: boolean;
}
