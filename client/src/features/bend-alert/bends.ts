import { brakePower } from "../../sim/ride/brakes";
import type { RideState } from "../../sim/ride/bike";
import type { BikeTuning } from "../../sim/ride/tuning";
import { LANE_CENTER, type Road } from "../../sim/road/road";

/** Curvature from which a stretch of road counts as a bend, a radius of about 80 m. */
const BEND = 0.0125;
/** Radians the road turns. Less than the first is not worth a sign. */
const SMALLEST_TURN = 0.5;
const SHARP_TURN = 1.05;
const HAIRPIN_TURN = 2;
const GRAVITY = 9.81;
/** Share of the highest speed the bike can hold, so the alert means it. */
const SPEED_SHARE = 0.9;
/** An alert that is on ends a little lower, or it would flicker while the rider brakes. */
const RELIEF_SHARE = 0.84;
/** Share of the grip to turn with. The rest is for the brakes and the throttle. */
const GRIP_SHARE = 0.8;
/** Share of the hardest braking that a rider dares to use. */
const BRAKE_SHARE = 0.5;
const REACTION_SECONDS = 0.6;
const NOTICE_SECONDS = 3;
const SHORTEST_NOTICE = 25;
const LOOK_STEP = 3;
/** Walking pace needs no sign. */
const SLOWEST_SPEED = 3;

export type BendShape = "slight" | "sharp" | "hairpin";

export interface Bend {
  start: number;
  /** Where it is tightest. */
  peak: number;
  end: number;
  radius: number;
  side: "left" | "right";
  /** Radians the road turns from start to end. */
  turn: number;
}

export interface BendAhead {
  bend: Bend;
  /** Only when this bike, on this road and with these brakes, has to slow down now. */
  isTooFast: boolean;
}

type Riding = Pick<RideState, "s" | "speed" | "frontHeat" | "rearHeat">;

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
    if (current?.side !== side) bends.push((current = { start: s, peak: s, end: s, radius: 1 / tightness, side, turn: 0 }));
    if (1 / tightness < current.radius) Object.assign(current, { peak: s, radius: 1 / tightness });
    current.end = s;
    current.turn += tightness;
  }
  return bends;
}

export const shapeOf = ({ turn }: Bend): BendShape => (turn >= HAIRPIN_TURN ? "hairpin" : turn >= SHARP_TURN ? "sharp" : "slight");

/** Metres per second this bike can hold at this place on the road. */
export function limitAt(s: number, road: Road, { tyreGrip, maxLean, bendAssist }: BikeTuning): number {
  const cornering = Math.min(Math.tan(maxLean), GRIP_SHARE * tyreGrip * road.steadyGripAt(s, LANE_CENTER));
  return Math.sqrt((cornering * GRAVITY) / (Math.max(Math.abs(road.at(s).curvature), 1e-4) * (1 - bendAssist)));
}

function braking({ s, frontHeat, rearHeat }: Riding, road: Road, tuning: BikeTuning): number {
  const brakes = tuning.frontBrake * brakePower(frontHeat) + tuning.rearBrake * 0.5 * brakePower(rearHeat);
  const grip = tuning.tyreGrip * road.steadyGripAt(s, LANE_CENTER) * GRAVITY;
  return Math.max(BRAKE_SHARE * Math.min(brakes, grip) + road.at(s).grade * GRAVITY, 1);
}

/** The first place ahead that the rider reaches too fast, even if they brake now. */
function placeToBrakeFor(road: Road, ride: Riding, tuning: BikeTuning, reach: number, share: number): number | null {
  const { s, speed } = ride;
  const slowing = braking(ride, road, tuning);
  for (let ahead = 0; ahead <= reach; ahead += LOOK_STEP) {
    const brakingMetres = Math.max(ahead - speed * REACTION_SECONDS, 0);
    if (speed ** 2 > (share * limitAt(s + ahead, road, tuning)) ** 2 + 2 * slowing * brakingMetres) return s + ahead;
  }
  return null;
}

/** The bend to show. One that needs braking now goes before one that is only next. */
export function bendAhead(bends: readonly Bend[], road: Road, ride: Riding, tuning: BikeTuning, isAlertOn = false): BendAhead | null {
  const { s, speed } = ride;
  if (speed < SLOWEST_SPEED) return null;
  const reach = Math.max(speed * NOTICE_SECONDS, SHORTEST_NOTICE);
  const place = placeToBrakeFor(road, ride, tuning, reach, isAlertOn ? RELIEF_SHARE : SPEED_SHARE);
  const tooFastFor = place === null ? undefined : bends.find(({ end }) => end >= place - LOOK_STEP);
  if (tooFastFor) return { bend: tooFastFor, isTooFast: true };
  const next = bends.find(({ start, peak, turn }) => peak >= s && start - s <= reach && turn >= SMALLEST_TURN);
  return next ? { bend: next, isTooFast: false } : null;
}
