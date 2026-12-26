import { execFile } from "node:child_process";
import { readdirSync } from "node:fs";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const run = promisify(execFile);
const PROJECT = new URL("..", import.meta.url);

// These run through headless mode, each in its own process, so several can run at once.
describe.concurrent("hard buildings that once broke the robot", () => {
  for (const file of readdirSync(new URL("buildings/hard/", PROJECT))) {
    it(file, { timeout: 60_000 }, async () => {
      const args = ["src/headless/run.ts", `buildings/hard/${file}`, "--max-time", "1200", "--slip", "0"];
      const { stdout } = await run("node", args, { cwd: PROJECT }); // throws if the robot crashed or didn't finish
      const explored = Number(stdout.match(/Explored\s+([\d.]+)%/)?.[1]);
      expect(explored).toBeGreaterThan(99);
    });
  }
});
