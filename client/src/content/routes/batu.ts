import type { RouteSpec } from "../../sim/road/route";
import shape from "./shapes/batu";
import skyline from "./shapes/batu_skyline";

/** A house of the town, facing the street. */
const house = (s: number, d: number) => ({ model: "rumah", s, d, turn: 0, height: 0.4, radius: 6 });

/**
 * The Songgoriti fork (Jalan Rajekwesi, "Klemuk") leaves this road at metre 100. It goes down to Jalan Arumdalu and
 * comes back at metre 4895.
 */
const route: RouteSpec = {
  id: "batu",
  name: "Pujon–Batu",
  credit: "© OpenStreetMap contributors",
  startHeight: 60,
  ...shape,
  // The import sees the town's cut terraces as cliffs: a cliff above, the valley over Batu, then flat streets.
  banks: [
    { start: 0, left: "valley", right: "cliff" },
    { start: 100, left: "cliff", right: "cliff" },
    { start: 200, left: "cliff", right: "valley" },
    { start: 800, left: "valley", right: "cliff" },
    { start: 3850, left: "flat", right: "flat" },
  ],
  climate: "highland",
  air: "morning",
  skyline,
  guidePosts: true,
  mist: [{ start: 1500, end: 2600 }],
  speedBumps: [],
  wetZone: { start: 2500, end: 2800 },
  forest: [
    { start: 900, end: 1150 },
    { start: 1950, end: 3500 },
  ],
  landmarks: [
    { s: 100, name: "Simpang Klemuk" },
    { s: 830, name: "Patung Sapi" },
    { s: 1350, name: "Payung" },
    { s: 1875, name: "Batas Kota Batu" },
    { s: 3690, name: "Songgoriti" },
    { s: 4895, name: "Arumdalu" },
    { s: 5400, name: "Pesanggrahan" },
  ],
  buildings: [
    // The cow statue at the turning to Coban Rondo, where part 2 ends.
    { model: "gerbang_coban_rondo", s: 830, d: 24, turn: 1.0, height: 0, radius: 14 },
    // The gate is 18 m from its own origin, so that it spans the road at the city limit.
    { model: "gerbang_batu", s: 1875, d: 18, turn: 0, height: 0, radius: 6 },
    { model: "rumah_oleholeh", s: 5340, d: -25, turn: -0.4, height: 0, radius: 9 },
    // Where the town starts: houses behind the stalls, on both sides.
    house(4150, -23), house(4170, 23), house(4330, 24), house(4500, -23), house(4520, 23), house(4610, -24),
    house(4800, -23), house(4830, 23), house(4980, 24), house(5130, -24), house(5150, 23), house(5280, 23),
    house(5390, 24), house(5440, -23),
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
