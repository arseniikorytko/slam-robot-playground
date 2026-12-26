import type { Score } from "./scoring.ts";

export interface MissionResult extends Score {
  isFinished: boolean;
  crashes: number;
  bumps: number;
  /** Simulated time in seconds. */
  time: number;
}

export interface Difficulty {
  /** From 0 (no problem at all) to 100 (the robot broke). */
  points: number;
  level: "Easy" | "Tricky" | "Hard" | "Robot breaker";
  /** Where the points come from. */
  parts: { label: string; points: number; max: number }[];
}

/** Even a tiny room takes a few seconds, so treat it like a room of this size, in square metres. */
const MIN_FLOOR_AREA = 30;

// Each part grows evenly from "nothing special" (no points) to "really bad" (all its points).
// Measured on about 45 buildings: the quickest take 0.3 seconds per square metre, a maze 4.2.
const PARTS: { label: string; max: number; from: number; to: number; measure: (result: MissionResult) => number }[] = [
  { label: "Missed floor", max: 30, from: 0, to: 0.3, measure: ({ explored }) => 1 - explored },
  { label: "Map mistakes", max: 30, from: 0, to: 0.2, measure: ({ accuracy }) => 1 - accuracy },
  { label: "Slowed it down", max: 25, from: 0.3, to: 3.3, measure: ({ time, floorArea }) => time / Math.max(floorArea, MIN_FLOOR_AREA) },
  { label: "Glass bumps", max: 15, from: 0, to: 30, measure: ({ bumps }) => bumps },
];

/** How hard was this building for the robot? */
export function rateDifficulty(result: MissionResult): Difficulty {
  const parts = PARTS.map(({ label, max, from, to, measure }) => {
    const share = (measure(result) - from) / (to - from);
    return { label, max, points: Math.round(max * Math.max(0, Math.min(1, share))) };
  });
  const isBroken = result.crashes > 0 || !result.isFinished;
  const points = isBroken ? 100 : parts.reduce((sum, part) => sum + part.points, 0);
  return { points, level: nameLevel(points), parts };
}

function nameLevel(points: number): Difficulty["level"] {
  if (points < 10) return "Easy";
  if (points < 25) return "Tricky";
  return points < 50 ? "Hard" : "Robot breaker";
}
