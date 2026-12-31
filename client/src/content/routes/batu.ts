import type { RouteSpec } from "../../sim/road/route";
import shape from "./shapes/batu";
import skyline from "./shapes/batu_skyline";

/**
 * The Songgoriti fork (Jalan Rajekwesi, "Klemuk") leaves this road at metre 100. It goes down to Jalan Arumdalu and
 * comes back at metre 4841.
 */
const route: RouteSpec = {
  id: "batu",
  name: "Pujon–Batu",
  credit: "© OpenStreetMap contributors",
  startHeight: 60,
  ...shape,
  // As imported up to the edge of town: the cut slope on the right and the drop to Songgoriti on the left.
  // In town the import sees the cut terraces as cliffs, so the land is flat there.
  banks: [
    { start: 0, left: "valley", right: "cliff" },
    { start: 100, left: "cliff", right: "cliff" },
    { start: 200, left: "cliff", right: "valley" },
    { start: 800, left: "valley", right: "cliff" },
    { start: 4850, left: "flat", right: "flat" },
  ],
  climate: "highland",
  air: "morning",
  skyline,
  guidePosts: true,
  mist: [{ start: 1200, end: 1800 }],
  speedBumps: [],
  wetZone: { start: 2500, end: 2800 },
  forest: [{ start: 900, end: 1150 }],
  landmarks: [
    { s: 99, name: "Simpang Klemuk" },
    { s: 824, name: "Patung Sapi" },
    { s: 1339, name: "Payung" },
    { s: 1858, name: "Batas Kota Batu" },
    { s: 3644, name: "Songgoriti" },
    { s: 4841, name: "Arumdalu" },
    { s: 5346, name: "Pesanggrahan" },
    { s: 6500, name: "Jalan Sudirman" },
    { s: 8046, name: "Tugu Apel" },
    { s: 8125, name: "Masjid An-Nur" },
    { s: 8215, name: "Alun-Alun Batu" },
    { s: 8310, name: "Bianglala" },
  ],
  buildings: [
    // The cow statue at the turning to Coban Rondo, where part 2 ends.
    { model: "gerbang_coban_rondo", s: 824, d: 24, turn: 1.0, height: 0, radius: 14 },
    // The gate is 18 m from its own origin, so that it spans the road at the city limit.
    { model: "gerbang_batu", s: 1858, d: 18, turn: 0, height: 0, radius: 6 },
    { model: "rumah_oleholeh", s: 5340, d: -25, turn: -0.4, height: 0, radius: 9 },
  ],
  stops: [
    { s: 420, side: -1, stall: "lapak_sayur" },
    { s: 760, side: -1, stall: "lapak_susu" },
    // Payung: the row of warungs on the edge above Batu.
    { s: 1270, side: -1 },
    { s: 1283, side: -1, stall: "lapak_jagung" },
    { s: 1296, side: -1 },
    { s: 1309, side: -1, stall: "lapak_susu" },
    { s: 1322, side: -1 },
    { s: 1420, side: -1, stall: "lapak_sate" },
    { s: 1433, side: -1 },
    { s: 1446, side: -1, stall: "lapak_jagung" },
    // More roofed warungs on the edge of the valley.
    { s: 2090, side: -1 },
    { s: 2103, side: -1, stall: "lapak_jagung" },
    { s: 3040, side: -1, stall: "lapak_susu" },
    { s: 3053, side: -1 },
    { s: 3320, side: -1 },
    { s: 3333, side: -1, stall: "lapak_sate" },
    { s: 3560, side: -1, stall: "lapak_jagung" },
    { s: 3573, side: -1 },
    { s: 3882, side: -1, stall: "lapak_jagung" },
    { s: 3918, side: -1 },
    { s: 4200, side: -1, stall: "lapak_ruko" },
    { s: 4420, side: -1, stall: "lapak_apel" },
    { s: 4700, side: 1, stall: "lapak_keripik" },
    // The gift shops, one after another on the way into town.
    { s: 5060, side: -1, stall: "lapak_apel" },
    { s: 5073, side: -1, stall: "lapak_keripik" },
    { s: 5086, side: -1, stall: "lapak_oleholeh" },
    { s: 5200, side: 1, stall: "lapak_oleholeh" },
    { s: 5213, side: 1, stall: "lapak_apel" },
  ],
};

export default route;
