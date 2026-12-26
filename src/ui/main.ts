import exampleFile from "../../buildings/example.json";
import { createEmptyBuilding, fromBuildingFile, PLOT, type Building } from "../sim/building.ts";
import { OccupancyMap } from "../robot/occupancyMap.ts";
import { createRandom } from "../shared/random.ts";
import { scanWithLaser } from "../sim/laser.ts";
import { BuildingEditor, type Tool } from "./buildingEditor.ts";
import { downloadBuilding, readBuilding } from "./buildingFiles.ts";
import { CanvasSurface } from "./canvasSurface.ts";
import { MapView } from "./mapView.ts";
import { WorldView } from "./worldView.ts";

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

let building = fromBuildingFile(exampleFile);

const worldSurface = new CanvasSurface(element("world-canvas"), PLOT);
const worldView = new WorldView(worldSurface);

const mapView = new MapView(new CanvasSurface(element("map-canvas"), PLOT));
let map = new OccupancyMap(PLOT);

const editor = new BuildingEditor({
  surface: worldSurface,
  getBuilding: () => building,
  getRobotPosition: () => building.robotStart,
  onRobotPlaced: () => {},
});

function useBuilding(next: Building): void {
  building = next;
  map = new OccupancyMap(PLOT);
}

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-tool]")) {
  button.addEventListener("click", () => {
    editor.tool = button.dataset.tool as Tool;
    for (const other of document.querySelectorAll("[data-tool]")) {
      other.setAttribute("aria-pressed", String(other === button));
    }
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

const random = createRandom(1);

function drawFrame(): void {
  const scan = scanWithLaser(building, building.robotStart, random);
  map.addScan(building.robotStart, scan);
  worldView.draw(building, building.robotStart, scan);
  mapView.draw(map, building.robotStart);
  requestAnimationFrame(drawFrame);
}
requestAnimationFrame(drawFrame);
