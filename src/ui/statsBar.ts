import type { Mission } from "../sim/mission.ts";
import type { Score } from "../sim/scoring.ts";
import { element } from "./dom.ts";

/** Scoring looks at the whole building, so do it only a few times per second. */
const SCORE_INTERVAL_MS = 250;

/** The robot's status at the top and the row of numbers below the panels. */
export class StatsBar {
  private score: Score = { explored: 0, floorArea: 0, foundWalls: 0, trueWalls: 0, accuracy: 0 };
  private nextScoreAt = 0;

  update(mission: Mission, isPlaying: boolean): void {
    const { robot, simulator, isFinished, positionError } = mission;
    const now = performance.now();
    if (now >= this.nextScoreAt) {
      this.score = mission.result;
      this.nextScoreAt = now + SCORE_INTERVAL_MS;
    }
    const hasStarted = simulator.time > 0;
    const status = isPlaying || isFinished ? robot.status : hasStarted ? "paused" : "ready";

    element("stat-status").textContent = status[0].toUpperCase() + status.slice(1);
    element("stat-status").classList.toggle("active", isPlaying);
    element("stat-status").classList.toggle("done", isFinished);
    // Round down, so it never says 100% too early.
    element("stat-explored").textContent = `${Math.floor(this.score.explored * 100)}%`;
    element("stat-accuracy").textContent = hasStarted ? `${(Math.floor(this.score.accuracy * 10000) / 100).toFixed(2)}%` : "–";
    element("stat-recognized").textContent = String(robot.estimator.recognized.length);
    element("stat-error").textContent = `${positionError.toFixed(2)} m`;
    element("stat-time").textContent = formatTime(simulator.time);
    element("stat-distance").textContent = `${simulator.distanceDriven.toFixed(1)} m`;
    element("stat-stops").textContent = String(robot.emergencyStops);
    element("stat-bumps").textContent = String(simulator.bumps.length);
    element("stat-crashes").textContent = String(simulator.crashes.length);
    element("stat-crashes").classList.toggle("bad", simulator.crashes.length > 0);
  }
}

function formatTime(seconds: number): string {
  const wholeSeconds = Math.floor(seconds);
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, "0")}`;
}
