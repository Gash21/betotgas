import type { Road, Surface } from "../road/road";
import type { RideInput, RideState } from "./bike";
import type { BikeTuning } from "./tuning";

/** What the bike is doing, for sound, effects and displays. Shares run from 0 to 1. */
export interface Telemetry {
  /** Metres per second. */
  speed: number;
  /** 0 is idle and 1 is the limiter. */
  engineSpeed: number;
  /** How hard the engine pulls. */
  engineLoad: number;
  /** How hard the closed throttle holds the bike back. */
  engineBraking: number;
  frontBrake: number;
  rearBrake: number;
  /** 0 is full grip and 1 is a lost tyre. */
  frontSlip: number;
  rearSlip: number;
  surface: Surface;
}

const THROTTLE_ENGINE_SHARE = 0.35;
const CLUTCH_SPEED = 3;

const share = (value: number) => Math.min(Math.max(value, 0), 1);

export function telemetryOf(state: RideState, input: RideInput, road: Road, tuning: BikeTuning): Telemetry {
  const { speed } = state;
  const isRiding = state.crashSecondsLeft === 0;
  const throttle = isRiding && !state.finished ? share(input.throttle) : 0;
  const topSpeed = Math.cbrt(tuning.power / tuning.airDrag);
  return {
    speed,
    engineSpeed: share((speed / topSpeed) * (1 - THROTTLE_ENGINE_SHARE) + throttle * THROTTLE_ENGINE_SHARE),
    engineLoad: throttle,
    engineBraking: isRiding ? (1 - throttle) * share(speed / CLUTCH_SPEED) : 0,
    frontBrake: share(input.frontBrake),
    rearBrake: share(input.rearBrake),
    frontSlip: state.frontSlide,
    rearSlip: state.rearSlide,
    surface: road.surfaceAt(state.s, state.d),
  };
}
