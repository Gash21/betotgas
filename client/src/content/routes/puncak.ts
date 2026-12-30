import type { RouteSpec } from "../../sim/road/route";
import shape from "./shapes/puncak";

export default {
  id: "puncak",
  name: "Puncak",
  credit: "© OpenStreetMap contributors",
  startHeight: 60,
  ...shape,
  climate: "highland",
  tea: [{ start: 60, end: 2260 }, { start: 3380, end: 3980 }],
  mist: [{ start: 2200, end: 3500 }],
  landmarks: [
    { s: 225, name: "Letter S" }, { s: 783, name: "Masjid Atta'awun" }, { s: 1105, name: "Huruf Puncak" },
    { s: 1764, name: "Letter U" }, { s: 3115, name: "Telaga Warna" }, { s: 3250, name: "Puncak Pass" },
  ],
  buildings: [{
    model: "masjid_attaawun", s: 783, d: 45, turn: -0.35, height: 4.5, radius: 28,
    sign: ["MASJID ATTA'AWUN", "Cisarua, Puncak"],
  }],
  speedBumps: [],
  wetZone: { start: 2640, end: 3060 },
  stops: [
    { s: 100, side: -1 }, { s: 113, side: -1 }, { s: 310, side: 1 },
    { s: 704, side: -1 }, { s: 717, side: -1 }, { s: 730, side: -1 }, { s: 743, side: -1 },
    { s: 1190, side: 1 }, { s: 1484, side: -1 }, { s: 1497, side: -1 }, { s: 2170, side: -1 },
    { s: 2822, side: 1 }, { s: 2835, side: 1 }, { s: 2848, side: 1 }, { s: 2861, side: 1 }, { s: 2874, side: 1 },
    { s: 3500, side: -1 }, { s: 3513, side: -1 }, { s: 3785, side: -1 },
  ],
} satisfies RouteSpec;
