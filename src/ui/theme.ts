// Colors used inside the canvases. The rest of the page is styled in style.css.

export type Rgb = readonly [red: number, green: number, blue: number];

export const COLORS = {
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
