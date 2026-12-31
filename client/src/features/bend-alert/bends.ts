import { LANE_CENTER, type Road } from "../../sim/road/road";

/** Curvature from which a stretch of road counts as a bend, a radius of about 80 m. */
const BEND = 0.0125;
const SHARP_RADIUS = 45;
const GRAVITY = 9.81;
/** Share of the hardest cornering that still leaves room for a mistake. */
const CALM_SHARE = 0.7;
const FIRM_BRAKING = 4;
const REACTION_SECONDS = 0.7;
const NOTICE_SECONDS = 3.5;
const SHORTEST_NOTICE = 25;
/** Walking pace needs no warning. */
const SLOWEST_SPEED = 3;

export interface Bend {
  start: number;
  /** Where it is tightest. */
  peak: number;
  radius: number;
  side: "left" | "right";
}

export interface BendAlert {
  bend: Bend;
  metres: number;
  isTooFast: boolean;
}

export interface Cornering {
  tyreGrip: number;
  maxLean: number;
}

export function bendsOn(road: Road): Bend[] {
  const bends: Bend[] = [];
  let current = null as Bend | null;
  for (let s = 0; s < road.length; s++) {
    const { curvature } = road.at(s);
    const radius = 1 / Math.max(Math.abs(curvature), 1e-6);
    const side = curvature > 0 ? "right" : "left";
    if (Math.abs(curvature) < BEND) current = null;
    else if (current?.side !== side) bends.push((current = { start: s, peak: s, radius, side }));
    else if (radius < current.radius) Object.assign(current, { peak: s, radius });
  }
  return bends;
}

/** Metres per second at which this bike rides the bend without using all of its lean or grip. */
export function calmSpeed({ peak, radius }: Bend, road: Road, { tyreGrip, maxLean }: Cornering): number {
  const cornering = Math.min(Math.tan(maxLean), tyreGrip * road.steadyGripAt(peak, LANE_CENTER));
  return Math.sqrt(CALM_SHARE * cornering * GRAVITY * radius);
}

/** The bend to warn for. One that needs braking now goes before one that is only sharp. */
export function alertFor(bends: readonly Bend[], road: Road, { s, speed }: { s: number; speed: number }, bike: Cornering): BendAlert | null {
  if (speed < SLOWEST_SPEED) return null;
  const reach = Math.max(speed * NOTICE_SECONDS, SHORTEST_NOTICE);
  let sharp: BendAlert | null = null;
  for (const bend of bends) {
    if (bend.peak < s) continue;
    const metres = Math.max(bend.start - s, 0);
    if (metres > reach) break;
    const brakingMetres = Math.max(bend.peak - s - speed * REACTION_SECONDS, 0);
    if (speed ** 2 > calmSpeed(bend, road, bike) ** 2 + 2 * FIRM_BRAKING * brakingMetres) return { bend, metres, isTooFast: true };
    if (bend.radius <= SHARP_RADIUS) sharp ??= { bend, metres, isTooFast: false };
  }
  return sharp;
}
