// Colors used inside the canvases. The rest of the page is styled in style.css.

export type Rgb = readonly [red: number, green: number, blue: number];
export type Theme = "dark" | "bright";

const DARK = {
  floor: [18, 25, 39] as Rgb,
  wall: [214, 223, 240] as Rgb,
  glass: [84, 160, 210] as Rgb,
  hiddenWall: [255, 107, 129] as Rgb,

  unknown: [11, 15, 23] as Rgb,
  mapFree: [29, 52, 79] as Rgb,
  mapWall: [255, 184, 92] as Rgb,

  gridLine: "rgba(255, 255, 255, 0.04)",
  beam: "rgba(55, 214, 192, 0.22)",
  beamHit: "#ff6b81",
  trail: "rgba(55, 214, 192, 0.45)",
  path: "#ffffff",
  crash: "#ff6b81",
  robot: "#37d6c0",
  ghost: "#ffd166",
  breadcrumb: "rgba(94, 234, 212, 0.75)",
  recognized: "rgba(134, 239, 172, 0.35)",
  realWall: "rgba(255, 255, 255, 0.5)",
  realGlass: "rgba(110, 195, 255, 0.8)",
  robotNose: "#0b0f17",
};

const BRIGHT: typeof DARK = {
  floor: [252, 253, 254],
  wall: [44, 54, 74],
  glass: [74, 150, 208],
  hiddenWall: [214, 48, 78],

  unknown: [214, 220, 229],
  mapFree: [252, 253, 254],
  mapWall: [204, 112, 10],

  gridLine: "rgba(20, 30, 50, 0.06)",
  beam: "rgba(0, 140, 120, 0.2)",
  beamHit: "#d6304e",
  trail: "rgba(0, 122, 106, 0.5)",
  path: "#1a2233",
  crash: "#d6304e",
  robot: "#009a86",
  ghost: "#b45309",
  breadcrumb: "rgba(0, 122, 106, 0.8)",
  recognized: "rgba(22, 130, 70, 0.4)",
  realWall: "rgba(20, 30, 50, 0.6)",
  realGlass: "rgba(20, 100, 180, 0.8)",
  robotNose: "#ffffff",
};

/** The colors of the current theme. Read them while drawing, because they can change. */
export let COLORS = DARK;

export function applyTheme(theme: Theme): void {
  COLORS = theme === "bright" ? BRIGHT : DARK;
  document.documentElement.dataset.theme = theme;
}
