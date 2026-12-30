import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { createRoad } from "../road/road";
import { startingState, step, STEP_SECONDS, type RideInput, type RideState } from "./bike";

const { tuning } = BIKES.get("matic");
const road = createRoad(ROUTES.get("bukit-kopi"));
const roadWithGrade = (grade: number) => ({
  ...road,
  length: 100_000,
  at: () => ({ x: 0, y: 0, z: 0, heading: 0, curvature: 0, grade }),
  bumpHeight: () => 0,
  surfaceAt: () => "dry" as const,
  gripAt: () => 1,
});
const coast: RideInput = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };
const kmh = (value: number) => value / 3.6;

function rideFor(seconds: number, from: Partial<RideState>, throttle: number, grade = 0): RideState {
  let state = { ...startingState(), ...from };
  for (let time = 0; time < seconds; time += STEP_SECONDS) {
    state = step(state, { ...coast, throttle }, roadWithGrade(grade), tuning);
  }
  return state;
}

/** Metres per second lost each second, on top of what the slope does. */
function heldBack(engineSpeed: number, grade = 0): number {
  const before = { speed: kmh(50), engineSpeed };
  const after = rideFor(0.1, before, 0, grade);
  return (before.speed - after.speed) / 0.1 - 9.81 * grade;
}

test("the gearbox holds the engine at one speed while the bike gains road speed", () => {
  const early = rideFor(4, {}, 1);
  const late = rideFor(8, {}, 1);
  expect(late.speed).toBeGreaterThan(early.speed * 1.4);
  expect(Math.abs(late.engineSpeed - early.engineSpeed)).toBeLessThan(0.03);
});

test("a gentle throttle cruises at a lower engine speed than a full one", () => {
  const rolling = { speed: kmh(45), engineSpeed: 0.4 };
  expect(rideFor(1.5, rolling, 0.25).engineSpeed).toBeLessThan(0.45);
  expect(rideFor(1.5, rolling, 1).engineSpeed).toBeGreaterThan(0.75);
});

test("closing the throttle at 50 km/h slows the bike by about 1 m/s every second, and more just after a hard pull", () => {
  const settled = heldBack(0.37);
  const afterPull = heldBack(0.85);
  expect(settled).toBeGreaterThan(0.9);
  expect(settled).toBeLessThan(1.8);
  expect(afterPull).toBeGreaterThan(settled + 0.7);
});

test("engine braking is stronger on a descent", () => {
  const flat = rideFor(3, { speed: kmh(40), engineSpeed: 0.4 }, 0, 0);
  const descent = rideFor(3, { speed: kmh(40), engineSpeed: 0.4 }, 0, -0.1);
  expect(descent.engineSpeed).toBeGreaterThan(flat.engineSpeed + 0.1);
});

test("the clutch lets go at walking pace, so the bike rolls to a stop with the engine idling", () => {
  const slow = rideFor(1, { speed: 2.5, engineSpeed: 0.2 }, 0);
  expect(slow.speed).toBeGreaterThan(2.2);
  expect(slow.engineSpeed).toBe(0);
});

test("engine speed stays between idle and the limiter", () => {
  let state = startingState();
  for (let tick = 0; tick < 20_000; tick++) {
    const throttle = Math.sin(tick / 90) > 0 ? 1 : 0;
    state = step(state, { ...coast, throttle }, roadWithGrade(Math.sin(tick / 700) * 0.15), tuning);
    if (!(state.engineSpeed >= 0 && state.engineSpeed <= 1)) throw new Error(`${state.engineSpeed} at ${tick}`);
  }
});
