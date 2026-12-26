import type { Point } from "../shared/geometry.ts";
import { cellAt, cellCenter, cellIndex } from "../shared/grid.ts";
import type { Mission } from "../sim/mission.ts";
import { findReachableFloor, scoreMap } from "../sim/scoring.ts";

/** The results of one run, as readable text. */
export function describeResults(mission: Mission, seed: number, realSeconds: number): string {
  const { simulator, robot, isFinished } = mission;
  const { building, crashes, truePose } = simulator;
  const score = scoreMap(building, robot.map, truePose);

  const lines = [
    building.name,
    `  Finished          ${isFinished ? "yes" : `NO, stopped at ${showPoint(truePose)}`}`,
    `  Crashes           ${crashes.length}`,
    ...crashes.slice(0, 5).map((crash) => `    at ${showPoint(crash)} after ${crash.time.toFixed(1)} s`),
    `  Emergency stops   ${robot.emergencyStops}`,
    `  Simulated time    ${simulator.time.toFixed(1)} s`,
    `  Distance driven   ${simulator.distanceDriven.toFixed(1)} m`,
    `  Explored          ${showPercent(score.explored)} of reachable space`,
    `  Map accuracy      ${showPercent(score.accuracy)}`,
  ];
  const missed = findMissedSpot(mission);
  if (missed) lines.push(`  Missed floor near ${showPoint(missed)}`);
  lines.push(`  (seed ${seed}, took ${realSeconds.toFixed(1)} s of real time)`);
  return lines.join("\n");
}

/** The robot's map as text: "#" wall, "." free, " " unknown, "R" robot, "?" missed floor. */
export function drawMapAsText({ simulator, robot }: Mission): string {
  const { shape } = robot.map;
  const missed = new Set(
    findReachableFloor(simulator.building, simulator.truePose).filter((index) => robot.map.stateOf(index) === "unknown"),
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
      else line += { wall: "#", free: ".", unknown: " " }[robot.map.stateOf(index)];
    }
    lines.push(line.trimEnd());
  }
  return lines.join("\n");
}

function findMissedSpot({ simulator, robot }: Mission): Point | null {
  const missed = findReachableFloor(simulator.building, simulator.truePose).find(
    (index) => robot.map.stateOf(index) === "unknown",
  );
  return missed === undefined ? null : cellCenter(robot.map.shape, missed);
}

/** Rounds down, so 99.99% never looks like a perfect 100%. */
function showPercent(share: number): string {
  return `${(Math.floor(share * 1000) / 10).toFixed(1)}%`;
}

function showPoint({ x, y }: Point): string {
  return `(x ${x.toFixed(2)} m, y ${y.toFixed(2)} m)`;
}
