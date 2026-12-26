import { describe, expect, it } from "vitest";
import { diagonal } from "../src/robot/matrix3.ts";
import { relaxLinks, stretchOf, type Link } from "../src/robot/poseGraph.ts";
import { addRelative, distanceBetween, relativeTo, type Pose } from "../src/shared/geometry.ts";

const CERTAINTY = diagonal(100, 100, 100);
const START: Pose = { x: 0, y: 0, heading: 0 };

/** Drives a square of 40 steps. The robot turns a bit too far every time, so its guess drifts. */
function drivenSquare(extraTurn: number): { truth: Pose[]; guess: Pose[]; links: Link[] } {
  const truth = [START];
  const guess = [START];
  const links: Link[] = [];
  for (let i = 0; i < 40; i++) {
    const turn = i % 10 === 9 ? Math.PI / 2 : 0;
    truth.push(addRelative(truth[i], { x: 0.5, y: 0, heading: turn }));
    const step = { x: 0.5, y: 0, heading: turn + extraTurn };
    guess.push(addRelative(guess[i], step));
    links.push({ from: i, to: i + 1, step, certainty: CERTAINTY });
  }
  return { truth, guess, links };
}

describe("pose graph", () => {
  it("leaves a path alone when nothing is stretched", () => {
    const { guess, links } = drivenSquare(0.01);
    relaxLinks(guess, links).forEach((pose, i) => expect(distanceBetween(pose, guess[i])).toBeLessThan(1e-6));
  });

  it("straightens the whole path when the robot recognizes where it started", () => {
    const { truth, guess, links } = drivenSquare(0.01);
    const worst = (poses: Pose[]) => Math.max(...poses.map((pose, i) => distanceBetween(pose, truth[i])));
    expect(worst(guess)).toBeGreaterThan(0.8);

    const backAtStart: Link = { from: 0, to: 40, step: relativeTo(truth[0], truth[40]), certainty: diagonal(1e4, 1e4, 1e4) };
    const relaxed = relaxLinks(guess, [...links, backAtStart]);

    expect(worst(relaxed)).toBeLessThan(0.25);
    expect(Math.hypot(...stretchOf(backAtStart, relaxed))).toBeLessThan(0.02);
    expect(relaxed[0]).toEqual(START);
  });

  it("moves the uncertain links most", () => {
    const poses = [START, { x: 1, y: 0, heading: 0 }, { x: 2, y: 0, heading: 0 }];
    const step = { x: 1, y: 0, heading: 0 };
    const links: Link[] = [
      { from: 0, to: 1, step, certainty: diagonal(1000, 1000, 1000) },
      { from: 1, to: 2, step, certainty: diagonal(10, 10, 1000) },
      { from: 0, to: 2, step: { x: 3, y: 0, heading: 0 }, certainty: diagonal(1000, 1000, 1000) },
    ];
    const [, middle, last] = relaxLinks(poses, links);
    expect(middle.x - 1).toBeLessThan(0.05);
    expect(last.x).toBeGreaterThan(2.95);
  });
});
