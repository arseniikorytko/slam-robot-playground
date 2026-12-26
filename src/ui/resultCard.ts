import { rateDifficulty } from "../sim/difficulty.ts";
import type { Mission } from "../sim/mission.ts";
import { element } from "./dom.ts";

/** The card on top of the robot's map that shows how hard the building was. Appears when the robot is done. */
export class ResultCard {
  private readonly card = element("result");
  /** The card belongs to this end of a run. A robot that looks again gets a new one. */
  private shownAt: { mission: Mission; time: number } | null = null;

  constructor() {
    element("result-close").addEventListener("click", () => (this.card.hidden = true));
  }

  update(mission: Mission): void {
    if (!mission.isFinished) {
      this.card.hidden = true;
      this.shownAt = null;
      return;
    }
    const { time } = mission.simulator;
    if (this.shownAt?.mission === mission && this.shownAt.time === time) return;
    this.shownAt = { mission, time };
    this.fill(mission);
    this.card.hidden = false;
  }

  private fill(mission: Mission): void {
    const { points, level, parts } = rateDifficulty(mission.result);
    element("result-level").textContent = level;
    element("result-points").textContent = String(points);
    element("result-broken").hidden = mission.result.crashes === 0;
    element("result-parts").replaceChildren(
      ...parts.map(({ label, points, max }) => {
        const row = document.createElement("li");
        const bar = document.createElement("div");
        bar.className = "bar";
        bar.style.setProperty("--filled", `${(points / max) * 100}%`);
        const value = document.createElement("span");
        value.textContent = `${points} / ${max}`;
        row.append(label, bar, value);
        return row;
      }),
    );
  }
}
