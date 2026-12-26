import { parseArgs } from "node:util";
import { DEFAULT_SEED, DEFAULT_WHEEL_SLIP } from "../sim/mission.ts";

export const HELP = `Runs the robot without a browser, at full speed.

  npm run headless -- <building.json> [more buildings] [options]

  --seed <number>       random seed, for repeating a run exactly (default ${DEFAULT_SEED})
  --slip <percent>      how badly the wheels slip: 0 is perfect (default ${DEFAULT_WHEEL_SLIP * 100})
  --no-correction       the robot only counts its wheel turns, so its map bends
  --max-time <seconds>  give up after this much simulated time (default 3600)
  --map                 also print the robot's map as text
  --help                show this text`;

export interface Options {
  files: string[];
  seed: number;
  /** As a share: 0.01 means 1%. */
  wheelSlip: number;
  selfCorrection: boolean;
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
      slip: { type: "string", default: String(DEFAULT_WHEEL_SLIP * 100) },
      "no-correction": { type: "boolean", default: false },
      "max-time": { type: "string", default: "3600" },
      map: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  return {
    files: positionals,
    seed: toNumber("--seed", values.seed),
    wheelSlip: toNumber("--slip", values.slip) / 100,
    selfCorrection: !values["no-correction"],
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
