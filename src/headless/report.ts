import type { Point } from "../shared/geometry.ts";
import { cellAt, cellCenter, cellIndex } from "../shared/grid.ts";
import type { Mission, MissionOptions } from "../sim/mission.ts";
import { rateDifficulty } from "../sim/difficulty.ts";
import { findReachableFloor } from "../sim/scoring.ts";

/** The results of one run, as readable text. */
export function describeResults(mission: Mission, { seed, wheelSlip }: Required<MissionOptions>, realSeconds: number): string {
  const { simulator, robot, isFinished } = mission;
  const { building, crashes, bumps, truePose } = simulator;
  const score = mission.result;
  const { points, level } = rateDifficulty(score);

  const lines = [
    building.name,
    `  Finished          ${isFinished ? "yes" : `NO, stopped at ${showPoint(truePose)}`}`,
    `  Crashes           ${crashes.length}`,
    ...crashes.slice(0, 5).map((crash) => `    at ${showPoint(crash)} after ${crash.time.toFixed(1)} s`),
    `  Bumps into glass  ${bumps.length}`,
    `  Emergency stops   ${robot.emergencyStops}`,
    `  Simulated time    ${simulator.time.toFixed(1)} s`,
    `  Distance driven   ${simulator.distanceDriven.toFixed(1)} m`,
    `  Position error    ${mission.positionError.toFixed(2)} m at the end`,
    `  Explored          ${showPercent(score.explored)} of reachable space`,
    `  Map accuracy      ${showPercent(score.accuracy, 2)}`,
    `    Found walls     ${showPercent(score.foundWalls, 2)} of the real walls it saw are on the map`,
    `    True walls      ${showPercent(score.trueWalls, 2)} of the walls on the map are real`,
    `  Difficulty        ${points} of 100 (${level})`,
  ];
  const [missed] = findMissedFloor(mission);
  if (missed) lines.push(`  Missed floor near ${showPoint(missed)}`);
  lines.push(`  (seed ${seed}, slip ${wheelSlip * 100}%, took ${realSeconds.toFixed(1)} s of real time)`);
  return lines.join("\n");
}

/** The robot's map as text: "#" wall, "G" glass, "." free, " " unknown, "R" robot, "?" missed floor. */
export function drawMapAsText({ simulator, robot }: Mission): string {
  const { shape } = robot.map;
  const missed = new Set(
    findMissedFloor({ simulator, robot }).map((spot) => {
      const { column, row } = cellAt(shape, spot);
      return cellIndex(shape, column, row);
    }),
  );
  const { column, row } = cellAt(shape, robot.pose);
  const robotIndex = cellIndex(shape, column, row);

  const lines: string[] = [];
  for (let r = 0; r < shape.rows; r++) {
    let line = "";
    for (let c = 0; c < shape.columns; c++) {
      const index = cellIndex(shape, c, r);
      if (index === robotIndex) line += "R";
      else if (missed.has(index)) line += "?";
      else line += { wall: "#", glass: "G", free: ".", unknown: " " }[robot.map.stateOf(index)];
    }
    lines.push(line.trimEnd());
  }
  return lines.join("\n");
}

function findMissedFloor({ simulator, robot }: Pick<Mission, "simulator" | "robot">): Point[] {
  const { building, truePose } = simulator;
  return findReachableFloor(building, truePose)
    .reachable.map((index) => cellCenter(building.shape, index))
    .filter((spot) => robot.map.stateAt(spot) === "unknown");
}

/** Rounds down, so 99.99% never looks like a perfect 100%. */
function showPercent(share: number, decimals = 1): string {
  const scale = 10 ** decimals;
  return `${(Math.floor(share * 100 * scale) / scale).toFixed(decimals)}%`;
}

function showPoint({ x, y }: Point): string {
  return `(x ${x.toFixed(2)} m, y ${y.toFixed(2)} m)`;
}
