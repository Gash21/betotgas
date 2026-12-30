import type { RouteSpec } from "../../sim/road/route";
import shape from "./shapes/lawu";

export default {
  id: "lawu",
  name: "Gunung Lawu",
  credit: "© OpenStreetMap contributors",
  startHeight: 60,
  ...shape,
  climate: "mountain",
  air: "morning",
  mountain: { bearing: 0.12, rise: 0.3 },
  mist: [{ start: 1900, end: 3150 }],
  landmarks: [
    { s: 214, name: "Gondosuli" }, { s: 535, name: "Embun Lawu" }, { s: 3015, name: "Cemoro Kandang" },
    { s: 3218, name: "Batas Jateng-Jatim" }, { s: 3724, name: "Cemoro Sewu" },
  ],
  buildings: [{
    model: "gerbang_cemoro_sewu", s: 3724, d: -23.5, turn: -0.6, height: 0.6, radius: 7.5,
  }],
  speedBumps: [],
  wetZone: { start: 2280, end: 2620 },
  guidePosts: true,
  stops: [
    { s: 190, side: -1 }, { s: 203, side: -1, stall: "lapak_sate" },
    { s: 535, side: -1 }, { s: 548, side: -1, stall: "lapak_stroberi" },
    { s: 1560, side: 1, stall: "lapak_stroberi" },
    { s: 2975, side: -1, stall: "lapak_sate" }, { s: 2988, side: -1 }, { s: 3001, side: -1, stall: "lapak_sate" },
    { s: 3014, side: -1, stall: "lapak_stroberi" }, { s: 3027, side: -1, stall: "lapak_sate" },
    { s: 3205, side: 1, stall: "lapak_stroberi" },
    { s: 3640, side: -1, stall: "lapak_sate" }, { s: 3653, side: -1 }, { s: 3666, side: -1, stall: "lapak_stroberi" },
    { s: 3679, side: -1, stall: "lapak_sate" },
    { s: 3754, side: -1 }, { s: 3767, side: -1, stall: "lapak_stroberi" },
    { s: 3700, side: 1 }, { s: 3713, side: 1, stall: "lapak_sate" }, { s: 3726, side: 1, stall: "lapak_stroberi" },
    { s: 3739, side: 1, stall: "lapak_sate" },
  ],
} satisfies RouteSpec;
