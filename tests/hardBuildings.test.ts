import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);
const PROJECT = new URL("..", import.meta.url);

/** Runs headless mode in its own process, so several can run at once. Throws if the robot crashed or didn't finish. */
async function runHeadless(file: string, ...options: string[]): Promise<string> {
  const args = ["src/headless/run.ts", `buildings/${file}`, "--max-time", "1200", ...options];
  return (await run("node", args, { cwd: PROJECT })).stdout;
}

/** "hard" holds buildings that once broke the robot. "glass" holds walls that its laser can't see. */
const FILES = ["hard", "glass"].flatMap((folder) =>
  readdirSync(new URL(`buildings/${folder}/`, PROJECT)).map((file) => `${folder}/${file}`),
);

describe.concurrent("difficult buildings", () => {
  for (const file of FILES) {
    it(`${file}: explored completely with an exact position`, { timeout: 60_000 }, async () => {
      const output = await runHeadless(file, "--slip", "0", "--no-correction");
      expect(Number(output.match(/Explored\s+([\d.]+)%/)?.[1])).toBeGreaterThan(99);
    });

    // Some gaps have only 2 cm to spare, so they can look closed here. That is allowed.
    it(`${file}: no crash with slipping wheels`, { timeout: 60_000 }, async () => {
      await runHeadless(file);
    });
  }
});
