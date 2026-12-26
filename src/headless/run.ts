import { readFileSync } from "node:fs";
import { fromBuildingFile } from "../sim/building.ts";
import { findWallsHiddenByGlass } from "../sim/hiddenWalls.ts";
import { Mission } from "../sim/mission.ts";
import { HELP, readOptions, type Options } from "./options.ts";
import { describeResults, drawMapAsText } from "./report.ts";

/** Runs one building and prints the results. Returns true if the robot finished without crashing. */
function runBuilding(file: string, { seed, wheelSlip, selfCorrection, maxTime, showMap }: Options): boolean {
  const building = fromBuildingFile(JSON.parse(readFileSync(file, "utf8")));
  if (findWallsHiddenByGlass(building, building.robotStart).length > 0) {
    console.log(`Note: sealed glass hides walls in ${file}. The website would ask for a door first.`);
  }
  const mission = new Mission(building, { seed, wheelSlip, selfCorrection });

  const startedAt = performance.now();
  while (!mission.isFinished && mission.simulator.time < maxTime) mission.tick();
  const realSeconds = (performance.now() - startedAt) / 1000;

  console.log(`${describeResults(mission, { seed, wheelSlip, selfCorrection }, realSeconds)}\n`);
  if (showMap) console.log(`${drawMapAsText(mission)}\n`);
  return mission.isFinished && mission.simulator.crashes.length === 0;
}

function main(): void {
  const options = readOptions(process.argv.slice(2));
  if (options.showHelp) {
    console.log(HELP);
    return;
  }
  const results = options.files.map((file) => runBuilding(file, options));
  if (results.includes(false)) process.exitCode = 1;
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
}
