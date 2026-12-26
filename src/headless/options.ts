import { parseArgs } from "node:util";
import { DEFAULT_SEED } from "../sim/mission.ts";

export const HELP = `Runs the robot without a browser, at full speed.

  npm run headless -- <building.json> [more buildings] [options]

  --seed <number>       random seed, for repeating a run exactly (default ${DEFAULT_SEED})
  --max-time <seconds>  give up after this much simulated time (default 3600)
  --map                 also print the robot's map as text
  --help                show this text`;

export interface Options {
  files: string[];
  seed: number;
  maxTime: number;
  showMap: boolean;
  showHelp: boolean;
}

export function readOptions(args: string[]): Options {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      seed: { type: "string", default: String(DEFAULT_SEED) },
      "max-time": { type: "string", default: "3600" },
      map: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  return {
    files: positionals,
    seed: toNumber("--seed", values.seed),
    maxTime: toNumber("--max-time", values["max-time"]),
    showMap: values.map,
    showHelp: values.help || positionals.length === 0,
  };
}

function toNumber(name: string, text: string): number {
  const value = Number(text);
  if (text.trim() === "" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${name} needs a positive number, not "${text}".`);
  }
  return value;
}
