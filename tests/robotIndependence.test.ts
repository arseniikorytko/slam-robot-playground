import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const ROBOT_FOLDER = new URL("../src/robot/", import.meta.url);

it("the robot's brain never imports the simulator, where the real walls are", () => {
  for (const file of readdirSync(ROBOT_FOLDER)) {
    const code = readFileSync(new URL(file, ROBOT_FOLDER), "utf8");
    const imports = [...code.matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)].map((match) => match[1]);
    for (const path of imports) expect(path, `${file} imports ${path}`).toMatch(/^(\.\/|\.\.\/shared\/)/);
  }
});
