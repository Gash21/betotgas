import type { RouteSpec } from "../../sim/road/route";
import shape from "./shapes/selorejo";
import shore from "./shapes/selorejo_water";

export default {
  id: "selorejo",
  name: "Ngantang–Selorejo",
  credit: "© OpenStreetMap contributors",
  startHeight: 60,
  ...shape,
  climate: "lowland",
  air: "morning",
  mountain: { bearing: -1.93, rise: 0.22 },
  water: { level: -55, shore, dam: { start: 4050, end: 4600, side: 1 } },
  landmarks: [
    { s: 40, name: "Ngantang" }, { s: 425, name: "Kali Konto" }, { s: 3520, name: "Pandansari" },
    { s: 3700, name: "Wisata Selorejo" }, { s: 4050, name: "Waduk Selorejo" }, { s: 4350, name: "Bendungan Selorejo" },
  ],
  // Past Pandansari the land falls to the reservoir on the right.
  banks: [{ start: 0, left: "valley", right: "cliff" }, { start: 3450, left: "cliff", right: "valley" }],
  speedBumps: [],
  wetZone: { start: 2820, end: 3120 },
  stops: [
    { s: 90, side: -1 }, { s: 103, side: -1 },
    { s: 1180, side: -1 }, { s: 1192, side: -1 }, { s: 1204, side: -1 }, { s: 1216, side: 1 }, { s: 1228, side: 1 },
    { s: 1240, side: 1 },
    { s: 2100, side: 1 }, { s: 2930, side: -1 },
    { s: 3520, side: -1 }, { s: 3560, side: -1, stall: "lapak_sate" },
    { s: 3700, side: -1 }, { s: 3713, side: -1 },
    { s: 4200, side: -1 }, { s: 4213, side: -1, stall: "lapak_sate" },
  ],
} satisfies RouteSpec;
