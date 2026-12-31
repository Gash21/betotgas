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
  mist: [{ start: 2050, end: 2880 }, { start: 2880, end: 3450 }],
  landmarks: [
    { s: 172, name: "Riung Gunung" }, { s: 225, name: "Letter S" }, { s: 519, name: "Bukit Paralayang" },
    { s: 783, name: "Masjid Atta'awun" },
    { s: 1105, name: "Huruf Puncak" }, { s: 1764, name: "Letter U" }, { s: 2788, name: "Rindu Alam" },
    { s: 2960, name: "Warpat" }, { s: 3089, name: "Telaga Warna" },
    { s: 3221, name: "Puncak Pass" }, { s: 3630, name: "Tugu Kecap" },
  ],
  buildings: [
    { model: "jembatan_riung_gunung", s: 172, d: 30, turn: 0, height: 5.8, radius: 8 },
    { model: "bukit_paralayang", s: 519, d: 40, turn: 0.5, height: -2, radius: 13 },
    {
      model: "masjid_attaawun", s: 783, d: 45, turn: -0.35, height: 4.5, radius: 28,
      sign: ["MASJID ATTA'AWUN", "Cisarua, Puncak"],
    },
    { model: "huruf_puncak", s: 1110, d: -42, turn: -0.7, height: 6, radius: 14 },
    { model: "pos_polisi", s: 2665, d: 23, turn: 0.3, height: 0, radius: 6 },
    { model: "resto_rindu_alam", s: 2788, d: 44, turn: 0, height: 0, radius: 24 },
    { model: "warpat", s: 2960, d: 33, turn: 0, height: 0, radius: 15 },
    { model: "gerbang_telaga_warna", s: 3089, d: -28, turn: -0.3, height: 0.5, radius: 12 },
    { model: "tugu_puncak_pass", s: 3226, d: 26, turn: 0.6, height: 0.5, radius: 10 },
    { model: "pos_polisi", s: 3290, d: -23, turn: -0.3, height: 0, radius: 6 },
    { model: "tugu_kecap", s: 3630, d: 21, turn: 0.5, height: 1, radius: 4 },
  ],
  speedBumps: [],
  wetZone: { start: 2640, end: 3060 },
  stops: [
    { s: 100, side: -1 }, { s: 113, side: -1 }, { s: 310, side: 1 }, { s: 440, side: -1, stall: "lapak_gemblong" },
    { s: 704, side: -1 }, { s: 717, side: -1 }, { s: 730, side: -1 }, { s: 743, side: -1 },
    { s: 1190, side: 1 }, { s: 1330, side: -1, stall: "lapak_mochi" }, { s: 1484, side: -1 }, { s: 1497, side: -1 },
    { s: 2010, side: -1, stall: "lapak_mochi" }, { s: 2170, side: -1 },
    { s: 2560, side: -1, stall: "lapak_gemblong" },
    { s: 2822, side: 1 }, { s: 2835, side: 1 }, { s: 2848, side: 1 }, { s: 2861, side: 1 }, { s: 2874, side: 1 },
    { s: 3420, side: -1, stall: "lapak_gemblong" }, { s: 3500, side: -1 }, { s: 3513, side: -1 },
    { s: 3720, side: -1, stall: "lapak_mochi" }, { s: 3785, side: -1 },
  ],
} satisfies RouteSpec;
