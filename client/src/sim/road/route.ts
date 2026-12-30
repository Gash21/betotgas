/** Everything that makes one road different from another. */
export interface RouteSpec {
  /** Lowercase letters, digits and dashes, at most 24. Sent to the server. */
  id: string;
  name: string;
  /** Metres above the horizon at the start. */
  startHeight: number;
  /** [length, radius], where a positive radius bends right and 0 is straight. */
  segments: readonly (readonly [number, number])[];
  /** Rise over run. Each wave adds height * sin(s / length). */
  slope: { average: number; waves: readonly { height: number; length: number }[] };
  speedBumps: readonly number[];
  wetZone: { start: number; end: number };
  /** Flat places beside the road, each with a warung. A side of 1 is right. */
  stops: readonly { s: number; side: -1 | 1 }[];
}
