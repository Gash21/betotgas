import type { BikeTuning } from "./tuning";

const STEP_UP_PER_SECOND = 1.8;
const STEP_DOWN_PER_SECOND = 0.9;
const CRUISE_ENGINE_SPEED = 0.2;
const FULL_THROTTLE_ENGINE_SPEED = 0.85;
const CLUTCH_SLIP_ENGINE_SPEED = 0.4;
/** Extra engine speed per unit of downhill grade, since the gearbox shortens to hold the bike back. */
const DESCENT_ENGINE_SPEED = 3;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** Below this speed the clutch lets go, so the engine neither pulls against nor holds the wheel. */
const clutchIsOpen = (speed: number, tuning: BikeTuning) => speed < tuning.clutchSpeed;

/**
 * Engine speed after one step, from 0 at idle to 1 at the limiter.
 * A scooter gearbox has no steps: it holds the engine where the throttle wants it, as far as its shortest and longest
 * ratio allow at this road speed.
 */
export function nextEngineSpeed(
  engineSpeed: number, throttle: number, speed: number, grade: number, tuning: BikeTuning, seconds: number,
): number {
  const slowest = speed / tuning.longGearSpeed;
  const fastest = speed / tuning.shortGearSpeed;
  const wanted =
    throttle > 0
      ? CRUISE_ENGINE_SPEED + throttle * (FULL_THROTTLE_ENGINE_SPEED - CRUISE_ENGINE_SPEED)
      : CRUISE_ENGINE_SPEED + Math.max(-grade, 0) * DESCENT_ENGINE_SPEED;
  const target = clutchIsOpen(speed, tuning)
    ? throttle * CLUTCH_SLIP_ENGINE_SPEED
    : clamp(wanted, slowest, Math.max(fastest, throttle * CLUTCH_SLIP_ENGINE_SPEED));
  const change = clamp(target - engineSpeed, -STEP_DOWN_PER_SECOND * seconds, STEP_UP_PER_SECOND * seconds);
  return clamp(engineSpeed + change, 0, 1);
}

/** How much of the strongest engine braking is holding the bike back, from 0 to 1. */
export function engineBrakingShare(engineSpeed: number, throttle: number, speed: number, tuning: BikeTuning): number {
  return clutchIsOpen(speed, tuning) ? 0 : (1 - throttle) * engineSpeed;
}
