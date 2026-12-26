import { fromBuildingFile, toBuildingFile, type Building } from "../sim/building.ts";

/** Saves the building as a .json file that headless mode can also run. */
export function downloadBuilding(building: Building): void {
  const text = JSON.stringify(toBuildingFile(building), null, 2);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = "my-building.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

export async function readBuilding(file: File): Promise<Building> {
  return fromBuildingFile(JSON.parse(await file.text()));
}
