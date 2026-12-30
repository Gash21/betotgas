import type { Road } from "../road/road";

export type VehicleKind = "angkot" | "truck" | "motorbike";

export interface KindSpec {
  /** Bumper to bumper. */
  length: number;
  width: number;
  /** Metres from the centre line to the middle of the vehicle. */
  laneOffset: number;
  slowestCruise: number;
  fastestCruise: number;
  /** Metres per second squared. */
  acceleration: number;
  /** Metres per second squared sideways that the driver accepts in a bend. */
  bendComfort: number;
}

export const KINDS: Record<VehicleKind, KindSpec> = {
  angkot: { length: 4.1, width: 1.52, laneOffset: 1.8, slowestCruise: 8, fastestCruise: 9.5, acceleration: 1.6, bendComfort: 1 },
  truck: { length: 6, width: 1.96, laneOffset: 1.75, slowestCruise: 6.5, fastestCruise: 7.5, acceleration: 0.9, bendComfort: 0.8 },
  motorbike: { length: 1.95, width: 0.64, laneOffset: 2.3, slowestCruise: 8.5, fastestCruise: 10.5, acceleration: 2, bendComfort: 1.4 },
};

const METRES_PER_VEHICLE = 130;
/** Metres of free road a rider gets at the start. */
const CLEAR_START = 75;
const SPACING_SPREAD = 0.7;
const MOTORBIKE_SHARE = 0.45;
const ANGKOT_SHARE = 0.35;

export interface Vehicle {
  kind: VehicleKind;
  /** 1 rides with the players, -1 comes towards them. */
  direction: 1 | -1;
  /** Metres from the centre line, positive to the right of the road. */
  d: number;
  cruise: number;
  /** From 0 to 1, for choosing a colour. */
  look: number;
  /** Metres driven from the end of the road where it came in. */
  place: number;
  speed: number;
  isBraking: boolean;
  /** False while it waits to come back in. */
  isOnRoad: boolean;
  /** Metres it is still drawn away from its place after a correction. */
  drift: number;
}

/** Numbers from 0 to 1 that are the same on every phone for the same text. */
function randomFrom(text: string): () => number {
  let state = 2166136261;
  for (const letter of text) state = Math.imul(state ^ letter.codePointAt(0)!, 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function kindFor(share: number): VehicleKind {
  if (share < MOTORBIKE_SHARE) return "motorbike";
  return share < MOTORBIKE_SHARE + ANGKOT_SHARE ? "angkot" : "truck";
}

/** The vehicles on a road. The same seed gives the same list, in the same order. */
export function createFleet(road: Road, seed: string): Vehicle[] {
  const random = randomFrom(seed);
  const perDirection = Math.floor(road.length / METRES_PER_VEHICLE);
  const spacing = road.length / perDirection;
  return ([1, -1] as const).flatMap((direction) =>
    Array.from({ length: perDirection }, (_, index): Vehicle => {
      const kind = kindFor(random());
      const { laneOffset, slowestCruise, fastestCruise } = KINDS[kind];
      const place = (index + (1 - SPACING_SPREAD) / 2 + random() * SPACING_SPREAD) * spacing;
      const beforeRoute = direction > 0 ? -road.start : road.end - road.length;
      return {
        kind, direction,
        d: -direction * laneOffset,
        cruise: slowestCruise + random() * (fastestCruise - slowestCruise),
        look: random(),
        place: beforeRoute + (direction > 0 ? Math.max(place, CLEAR_START) : place),
        speed: slowestCruise, isBraking: false, isOnRoad: true, drift: 0,
      };
    }));
}
