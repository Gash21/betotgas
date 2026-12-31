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
  shape: BendShape;
  side: Bend["side"];
  /** Only when this bike, on this road and with these brakes, has to slow down now. */
  isTooFast: boolean;
}

/** What one bike can do on one road, worked out once because the sign is drawn every frame. */
export interface BendPlan {
  road: Road;
  tuning: BikeTuning;
  bends: readonly Bend[];
  /** `limitAt` for every metre of the route. */
  limits: Float64Array;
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

export const planBends = (road: Road, tuning: BikeTuning, bends: readonly Bend[] = bendsOn(road)): BendPlan => ({
  road,
  tuning,
  bends,
  limits: Float64Array.from({ length: Math.ceil(road.length) }, (_, s) => limitAt(s, road, tuning)),
});

function braking({ s, frontHeat, rearHeat }: Riding, { road, tuning }: BendPlan): number {
  const brakes = tuning.frontBrake * brakePower(frontHeat) + tuning.rearBrake * 0.5 * brakePower(rearHeat);
  const grip = tuning.tyreGrip * road.steadyGripAt(s, LANE_CENTER) * GRAVITY;
  return Math.max(BRAKE_SHARE * Math.min(brakes, grip) + road.at(s).grade * GRAVITY, 1);
}

/** The first place ahead that the rider reaches too fast, even if they brake now. */
function placeToBrakeFor(plan: BendPlan, ride: Riding, reach: number, share: number): number | null {
  const { s, speed } = ride;
  const slowing = braking(ride, plan);
  for (let ahead = 0; ahead <= reach; ahead += LOOK_STEP) {
    const limit = plan.limits[Math.round(s + ahead)] ?? Infinity;
    const brakingMetres = Math.max(ahead - speed * REACTION_SECONDS, 0);
    if (speed ** 2 > (share * limit) ** 2 + 2 * slowing * brakingMetres) return s + ahead;
  }
  return null;
}

/** A curve can be too fast for this bike and still too gentle to be on the list of bends. */
function curveAt(place: number, { road, bends }: BendPlan): Pick<BendAhead, "shape" | "side"> {
  const bend = bends.find(({ start, end }) => start <= place + LOOK_STEP && end >= place - LOOK_STEP);
  if (bend) return { shape: shapeOf(bend), side: bend.side };
  return { shape: "slight", side: road.at(place).curvature > 0 ? "right" : "left" };
}

/** The bend to show. One that needs braking now goes before one that is only next. */
export function bendAhead(plan: BendPlan, ride: Riding, isAlertOn = false): BendAhead | null {
  const { s, speed } = ride;
  if (speed < SLOWEST_SPEED) return null;
  const reach = Math.max(speed * NOTICE_SECONDS, SHORTEST_NOTICE);
  const place = placeToBrakeFor(plan, ride, reach, isAlertOn ? RELIEF_SHARE : SPEED_SHARE);
  if (place !== null) return { ...curveAt(place, plan), isTooFast: true };
  const next = plan.bends.find(({ start, peak, turn }) => peak >= s && start - s <= reach && turn >= SMALLEST_TURN);
  return next ? { shape: shapeOf(next), side: next.side, isTooFast: false } : null;
}
