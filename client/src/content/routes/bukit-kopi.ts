import type { RouteSpec } from "../../sim/road/route";

export default {
  id: "bukit-kopi",
  name: "Bukit Kopi",
  startHeight: 60,
  segments: [
    [80, 0], [60, 90], [30, 0], [70, -70], [50, 0], [60, 55], [30, 0],
    [65, -48], [40, 0], [90, 130], [60, 0], [70, -60], [25, 0], [60, 50],
    [80, 0], [80, -110], [50, 0], [70, 75], [30, 0], [100, 0],
  ],
  slope: { average: -0.035, waves: [{ height: 0.035, length: 47 }, { height: 0.015, length: 19 }] },
  speedBumps: [335, 905],
  wetZone: { start: 690, end: 830 },
  stops: [
    { s: 95, side: -1 }, { s: 320, side: 1 }, { s: 505, side: -1 }, { s: 890, side: 1 }, { s: 1050, side: -1 },
  ],
} satisfies RouteSpec;
