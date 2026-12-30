/** What rises or falls beside the road. */
export type Bank = "cliff" | "valley";

/** A hole in the tarmac, in metres. The middle is at `s` and `d`. */
export interface Pothole {
  s: number;
  d: number;
  /** Along the road. */
  length: number;
  width: number;
  depth: number;
}

/** Everything that makes one road different from another. */
export interface RouteSpec {
  /** Lowercase letters, digits and dashes, at most 24. Sent to the server. */
  id: string;
  name: string;
  /** Who to credit for the shape of the road. Show it wherever the route is chosen. */
  credit?: string;
  /** Metres above the horizon at the start. */
  startHeight: number;
  /** [length, radius] in whole metres of length, where a positive radius bends right and 0 is straight. */
  segments: readonly (readonly [number, number])[];
  /** Rise over run, where each wave adds height * sin(s / length), or measured heights at an even spacing. */
  slope:
    | { average: number; waves: readonly { height: number; length: number }[] }
    | { spacing: number; heights: readonly number[] };
  /** Each entry holds from its start to the next one. Without it, the cliff is on the right and the valley on the left. */
  banks?: readonly { start: number; left: Bank; right: Bank }[];
  speedBumps: readonly number[];
  potholes?: readonly Pothole[];
  wetZone: { start: number; end: number };
  /** Flat places beside the road, each with a warung. A side of 1 is right. */
  stops: readonly { s: number; side: -1 | 1 }[];
}
