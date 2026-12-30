import type { Road, Surface } from "../road/road";
import { pegScrape, type RideInput, type RideState } from "./bike";
import { engineBrakingShare, isShiftingUp } from "./engine";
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
  /** How much of its grip the harder working tyre uses, which warns before it slides. */
  gripUse: number;
  /** How hard the footrest is dragged over the road. */
  pegScrape: number;
  surface: Surface;
}

const share = (value: number) => Math.min(Math.max(value, 0), 1);

export function telemetryOf(state: RideState, input: RideInput, road: Road, tuning: BikeTuning): Telemetry {
  const { speed } = state;
  const isRiding = state.crashSecondsLeft === 0;
  const throttle = isRiding && !state.finished ? share(input.throttle) : 0;
  const isShifting = isShiftingUp(state.engineSpeed, state.gear, speed, tuning);
  return {
    speed,
    engineSpeed: state.engineSpeed,
    engineLoad: isShifting ? 0 : throttle,
    engineBraking: isRiding && !isShifting ? engineBrakingShare(state.engineSpeed, throttle, speed, tuning) : 0,
    frontBrake: share(input.frontBrake),
    rearBrake: share(input.rearBrake),
    frontSlip: state.frontSlide,
    rearSlip: state.rearSlide,
    gripUse: share(Math.max(state.frontGripUse, state.rearGripUse)),
    pegScrape: isRiding ? pegScrape(state.lean, tuning) : 0,
    surface: road.surfaceAt(state.s, state.d),
  };
}
