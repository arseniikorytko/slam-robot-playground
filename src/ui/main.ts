import exampleFile from "../../buildings/example.json";
import { createRandom } from "../shared/random.ts";
import { ROBOT_RADIUS } from "../shared/robotBody.ts";
import { createEmptyBuilding, fromBuildingFile, PLOT, type Building } from "../sim/building.ts";
import { LASER, scanWithLaser } from "../sim/laser.ts";
import { DEFAULT_WHEEL_SLIP } from "../sim/mission.ts";
import { BuildingEditor, type Tool } from "./buildingEditor.ts";
import { downloadBuilding, readBuilding } from "./buildingFiles.ts";
import { CanvasSurface } from "./canvasSurface.ts";
import { element } from "./dom.ts";
import { MapView } from "./mapView.ts";
import { MissionPlayer } from "./missionPlayer.ts";
import { ResultCard } from "./resultCard.ts";
import { SealedGlassWarning } from "./sealedGlassWarning.ts";
import { StatsBar } from "./statsBar.ts";
import { setUpThemeSwitch } from "./themeSwitch.ts";
import { WorldView } from "./worldView.ts";

setUpThemeSwitch();

let building = fromBuildingFile(exampleFile);
const player = new MissionPlayer(building);

const worldSurface = new CanvasSurface(element("world-canvas"), PLOT);
const worldView = new WorldView(worldSurface);
const mapView = new MapView(new CanvasSurface(element("map-canvas"), player.mission.robot.map.shape));
const statsBar = new StatsBar();
const resultCard = new ResultCard();
const sealedGlassWarning = new SealedGlassWarning();

// --- Drawing the building ---

/** Even a perfect robot can't stop instantly, so no walls right in front of a moving one. In metres. */
const BRAKING_ROOM = 0.25;

const editor = new BuildingEditor({
  surface: worldSurface,
  getBuilding: () => building,
  getProtectedZone: () => {
    const { truePose, time } = player.mission.simulator;
    return { center: truePose, radius: ROBOT_RADIUS + (time > 0 ? BRAKING_ROOM : 0) };
  },
  onRobotPlaced: () => restart(),
  onWallsChanged: () => player.onBuildingEdited(),
  onStrokeEnd: () => {
    // Drawing a building takes many strokes, so only complain while the robot drives or until it's fixed.
    const isWarning = sealedGlassWarning.hiddenWalls.size > 0;
    if ((player.isPlaying || isWarning) && !isBuildingFair()) player.isPlaying = false;
  },
});

function isBuildingFair(): boolean {
  return sealedGlassWarning.check(building, player.mission.simulator.truePose);
}

function restart(): void {
  sealedGlassWarning.clear();
  player.restart(building);
}

function useBuilding(next: Building): void {
  building = next;
  restart();
}

const toolButtons = document.querySelectorAll<HTMLButtonElement>("[data-tool]");
for (const button of toolButtons) {
  button.addEventListener("click", () => {
    editor.tool = button.dataset.tool as Tool;
    for (const other of toolButtons) other.setAttribute("aria-pressed", String(other === button));
  });
}

element("example").addEventListener("click", () => useBuilding(fromBuildingFile(exampleFile)));
element("clear").addEventListener("click", () => useBuilding(createEmptyBuilding()));
element("save").addEventListener("click", () => downloadBuilding(building));

const filePicker = element<HTMLInputElement>("file-picker");
element("open").addEventListener("click", () => filePicker.click());
filePicker.addEventListener("change", async () => {
  const file = filePicker.files?.[0];
  if (!file) return;
  try {
    useBuilding(await readBuilding(file));
  } catch (error) {
    alert(`That file can't be opened. ${error instanceof Error ? error.message : ""}`);
  }
  filePicker.value = ""; // so the same file can be opened again
});

// --- Running the robot ---

const SPEEDS = [0.5, 1, 2, 4, 8, 16];
const startButton = element<HTMLButtonElement>("start");
const speedSlider = element<HTMLInputElement>("speed");

startButton.addEventListener("click", () => {
  player.isPlaying = !player.isPlaying && isBuildingFair();
});
element("reset").addEventListener("click", restart);

function applySpeed(): void {
  player.speed = SPEEDS[speedSlider.valueAsNumber];
  element("speed-label").textContent = `${player.speed}x`;
}
speedSlider.addEventListener("input", applySpeed);
applySpeed();

// The slider covers the useful range. The number box also accepts exact and extreme values.
const slipSlider = element<HTMLInputElement>("slip");
const slipNumber = element<HTMLInputElement>("slip-number");
let slipPercent = DEFAULT_WHEEL_SLIP * 100;

function applySlip(percent: number): void {
  slipPercent = percent;
  slipSlider.valueAsNumber = percent;
  player.setWheelSlip(percent / 100);
}

slipSlider.addEventListener("input", () => {
  applySlip(slipSlider.valueAsNumber);
  slipNumber.valueAsNumber = slipPercent;
});
slipNumber.addEventListener("input", () => {
  const isUsable = slipNumber.value !== "" && slipNumber.validity.valid;
  if (isUsable) applySlip(slipNumber.valueAsNumber);
});
// After typing something unusable, go back to the slip that is really in use.
slipNumber.addEventListener("change", () => (slipNumber.valueAsNumber = slipPercent));

applySlip(slipPercent);
slipNumber.valueAsNumber = slipPercent;

const correctionCheckbox = element<HTMLInputElement>("correction");
correctionCheckbox.addEventListener("change", () => {
  player.selfCorrection = correctionCheckbox.checked;
  restart();
});

const compareCheckbox = element<HTMLInputElement>("compare");

// --- Drawing every frame ---

// The beams on screen are drawn without noise and at the in-between position,
// so they move smoothly. The robot gets its own, noisy scans.
const DISPLAY_LASER = { ...LASER, noise: 0 };
const displayRandom = createRandom(0);

let lastFrameTime = performance.now();

function drawFrame(now: number): void {
  // After switching tabs, don't try to catch up on all the missed time.
  const elapsedSeconds = Math.min(Math.max(now - lastFrameTime, 0) / 1000, 0.1);
  lastFrameTime = now;
  player.advance(elapsedSeconds);

  const { mission, smoothPoses, trail, isPlaying } = player;
  const beams = scanWithLaser(building, smoothPoses.real, displayRandom, DISPLAY_LASER);
  worldView.draw(mission.simulator, smoothPoses.real, smoothPoses.believed, beams, sealedGlassWarning.hiddenWalls);
  mapView.draw(mission.robot, smoothPoses.believed, trail, compareCheckbox.checked ? building : null);
  statsBar.update(mission, isPlaying);
  resultCard.update(mission);

  startButton.textContent = isPlaying ? "Pause" : "Start";
  startButton.disabled = mission.isFinished;
  requestAnimationFrame(drawFrame);
}
requestAnimationFrame(drawFrame);
