import { LANE_CENTER, type Road } from "../../sim/road/road";

/** Curvature from which a stretch of road counts as a bend, a radius of about 80 m. */
const BEND = 0.0125;
const SHARP_RADIUS = 45;
/** Radians. A tight kink that hardly turns the road needs no warning. */
const SHARP_TURN = 1.05;
const HAIRPIN_TURN = 2;
const GRAVITY = 9.81;
/** Share of the highest speed the bike can hold, so the warning means it. */
const SPEED_SHARE = 0.9;
const FIRM_BRAKING = 5;
const REACTION_SECONDS = 0.6;
const NOTICE_SECONDS = 3;
const SHORTEST_NOTICE = 25;
/** Walking pace needs no warning. */
const SLOWEST_SPEED = 3;

export type BendShape = "slight" | "sharp" | "hairpin";

export interface Bend {
  start: number;
  /** Where it is tightest. */
  peak: number;
  radius: number;
  side: "left" | "right";
  /** Radians the road turns from start to end. */
  turn: number;
}

export interface BendAlert {
  bend: Bend;
  isTooFast: boolean;
}

export interface Cornering {
  tyreGrip: number;
  maxLean: number;
  bendAssist: number;
}

export function bendsOn(road: Road): Bend[] {
  const bends: Bend[] = [];
  let current = null as Bend | null;
  for (let s = 0; s < road.length; s++) {
    const { curvature } = road.at(s);
    const tightness = Math.abs(curvature);
    if (tightness < BEND) {
      current = null;
      continue;
    }
    const side = curvature > 0 ? "right" : "left";
    if (current?.side !== side) bends.push((current = { start: s, peak: s, radius: 1 / tightness, side, turn: 0 }));
    if (1 / tightness < current.radius) Object.assign(current, { peak: s, radius: 1 / tightness });
    current.turn += tightness;
  }
  return bends;
}

export const isSharp = ({ radius, turn }: Bend) => radius <= SHARP_RADIUS && turn >= SHARP_TURN;

export const shapeOf = ({ turn }: Bend): BendShape => (turn >= HAIRPIN_TURN ? "hairpin" : turn >= SHARP_TURN ? "sharp" : "slight");

/** Metres per second just below the speed at which this bike runs wide in the bend. */
export function highestSpeed({ peak, radius }: Bend, road: Road, { tyreGrip, maxLean, bendAssist }: Cornering): number {
  const cornering = Math.min(Math.tan(maxLean), tyreGrip * road.steadyGripAt(peak, LANE_CENTER));
  return SPEED_SHARE * Math.sqrt((cornering * GRAVITY * radius) / (1 - bendAssist));
}

/** The bend to warn for. One that needs braking now goes before one that is only sharp. */
export function alertFor(bends: readonly Bend[], road: Road, { s, speed }: { s: number; speed: number }, bike: Cornering): BendAlert | null {
  if (speed < SLOWEST_SPEED) return null;
  const reach = Math.max(speed * NOTICE_SECONDS, SHORTEST_NOTICE);
  let sharp: BendAlert | null = null;
  for (const bend of bends) {
    if (bend.peak < s) continue;
    if (bend.start - s > reach) break;
    const brakingMetres = Math.max(bend.peak - s - speed * REACTION_SECONDS, 0);
    if (speed ** 2 > highestSpeed(bend, road, bike) ** 2 + 2 * FIRM_BRAKING * brakingMetres) return { bend, isTooFast: true };
    if (isSharp(bend)) sharp ??= { bend, isTooFast: false };
  }
  return sharp;
}
