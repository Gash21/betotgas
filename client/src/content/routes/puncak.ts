import type { RouteSpec } from "../../sim/road/route";
import shape from "./shapes/puncak";

export default {
  id: "puncak",
  name: "Puncak",
  credit: "© OpenStreetMap contributors",
  startHeight: 60,
  ...shape,
  speedBumps: [],
  wetZone: { start: 2640, end: 3060 },
  stops: [
    { s: 110, side: -1 }, { s: 310, side: 1 }, { s: 720, side: -1 }, { s: 1190, side: 1 }, { s: 1490, side: -1 },
    { s: 2170, side: -1 }, { s: 2495, side: 1 }, { s: 2850, side: 1 }, { s: 3500, side: -1 }, { s: 3785, side: -1 },
  ],
} satisfies RouteSpec;
