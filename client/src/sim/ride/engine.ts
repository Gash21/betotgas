import type { BikeTuning } from "./tuning";

const STEP_UP_PER_SECOND = 1.8;
const STEP_DOWN_PER_SECOND = 0.9;
/** Engine speed falls faster when the clutch is pulled for the next gear. */
const SHIFT_DROP_PER_SECOND = 1.3;
const SHIFT_IS_DONE_WITHIN = 0.03;
const SHIFT_SECONDS = 0.34;
const CLUTCH_IN_SECONDS = 0.07;
const CLUTCH_OUT_SECONDS = 0.16;
const CRUISE_ENGINE_SPEED = 0.2;
const FULL_THROTTLE_ENGINE_SPEED = 0.85;
const CLUTCH_SLIP_ENGINE_SPEED = 0.4;
/** Extra engine speed per unit of downhill grade, since the gearbox shortens to hold the bike back. */
const DESCENT_ENGINE_SPEED = 3;
/** Engine speed at which the rider shifts. The gap between the two keeps the gearbox from hunting. */
const SHIFT_UP = { cruising: 0.52, fullThrottle: 0.93 };
const SHIFT_DOWN = { cruising: 0.38, fullThrottle: 0.78 };

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/** Below this speed the clutch lets go, so the engine neither pulls against nor holds the wheel. */
const clutchIsOpen = (speed: number, tuning: BikeTuning) => speed < tuning.clutchSpeed;

/** Engine speed while the clutch is closed in a gear. It rises exactly with the road speed. */
export function gearedEngineSpeed(gear: number, speed: number, { gearSpeeds, idleShare }: BikeTuning): number {
  return clamp((speed / gearSpeeds[gear]! - idleShare) / (1 - idleShare), 0, 1);
}

/** The rider has pulled the clutch and shut the throttle for the next gear, so the engine neither drives nor brakes. */
export function isShiftingUp(engineSpeed: number, gear: number, speed: number, tuning: BikeTuning): boolean {
  return !tuning.hasSteplessGearbox && gear > 0 && engineSpeed > gearedEngineSpeed(gear, speed, tuning) + SHIFT_IS_DONE_WITHIN;
}

/** Index of the gear after one step. The rider shifts early when cruising and late at full throttle. */
export function nextGear(gear: number, throttle: number, speed: number, tuning: BikeTuning): number {
  if (tuning.hasSteplessGearbox) return 0;
  const engineSpeedIn = (index: number) => speed / tuning.gearSpeeds[index]!;
  const isLast = gear === tuning.gearSpeeds.length - 1;
  if (!isLast && engineSpeedIn(gear) > SHIFT_UP.cruising + throttle * (SHIFT_UP.fullThrottle - SHIFT_UP.cruising)) return gear + 1;
  if (gear > 0 && engineSpeedIn(gear - 1) < SHIFT_DOWN.cruising + throttle * (SHIFT_DOWN.fullThrottle - SHIFT_DOWN.cruising)) return gear - 1;
  return gear;
}

/** Seconds left of the last gear change, above zero for a higher gear and below it for a lower one. */
export function nextShift(shift: number, gearChange: number, seconds: number): number {
  if (gearChange !== 0) return Math.sign(gearChange) * SHIFT_SECONDS;
  return Math.sign(shift) * Math.max(Math.abs(shift) - seconds, 0);
}

/** How far the foot moves the gear pedal, from -1 at the bottom to 1 at the top. */
export function gearPedal(shift: number): number {
  return Math.sign(shift) * Math.sin(Math.PI * Math.min(Math.abs(shift) / SHIFT_SECONDS, 1));
}

/** How far the clutch lever is pulled. It is held in at a standstill, let out to pull away and pulled for every gear. */
export function nextClutch(clutch: number, shift: number, throttle: number, speed: number, tuning: BikeTuning, seconds: number): number {
  if (tuning.hasSteplessGearbox) return 0;
  const pullingAway = clutchIsOpen(speed, tuning) ? 1 - throttle * (speed / tuning.clutchSpeed) : 0;
  const wanted = Math.abs(shift) > CLUTCH_OUT_SECONDS ? 1 : pullingAway;
  return clamp(wanted, clutch - seconds / CLUTCH_OUT_SECONDS, clutch + seconds / CLUTCH_IN_SECONDS);
}

function steplessEngineSpeed(throttle: number, speed: number, grade: number, { gearSpeeds }: BikeTuning): number {
  const slowest = speed / gearSpeeds.at(-1)!;
  const fastest = speed / gearSpeeds[0]!;
  const wanted =
    throttle > 0
      ? CRUISE_ENGINE_SPEED + throttle * (FULL_THROTTLE_ENGINE_SPEED - CRUISE_ENGINE_SPEED)
      : CRUISE_ENGINE_SPEED + Math.max(-grade, 0) * DESCENT_ENGINE_SPEED;
  return clamp(wanted, slowest, Math.max(fastest, throttle * CLUTCH_SLIP_ENGINE_SPEED));
}

/**
 * Engine speed after one step, from 0 at idle to 1 at the limiter.
 * A scooter gearbox holds the engine where the throttle wants it. A manual one ties it to the road speed.
 */
export function nextEngineSpeed(
  engineSpeed: number, gear: number, throttle: number, speed: number, grade: number, tuning: BikeTuning, seconds: number,
): number {
  const slipping = throttle * CLUTCH_SLIP_ENGINE_SPEED;
  let target = slipping;
  if (!clutchIsOpen(speed, tuning)) {
    target = tuning.hasSteplessGearbox
      ? steplessEngineSpeed(throttle, speed, grade, tuning)
      : Math.max(gearedEngineSpeed(gear, speed, tuning), gear === 0 ? slipping : 0);
  }
  const fall = tuning.hasSteplessGearbox ? STEP_DOWN_PER_SECOND : SHIFT_DROP_PER_SECOND;
  const change = clamp(target - engineSpeed, -fall * seconds, STEP_UP_PER_SECOND * seconds);
  return clamp(engineSpeed + change, 0, 1);
}

/** How much of the strongest engine braking is holding the bike back, from 0 to 1. */
export function engineBrakingShare(engineSpeed: number, throttle: number, speed: number, tuning: BikeTuning): number {
  return clutchIsOpen(speed, tuning) ? 0 : (1 - throttle) * engineSpeed;
}
