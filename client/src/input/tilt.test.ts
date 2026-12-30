import { expect, test } from "vitest";
import { steerFromTilt, tiltDegrees } from "./tilt";

test("a level phone is not turned in any screen rotation", () => {
  expect(tiltDegrees(60, 0, 0)).toBeCloseTo(0);
  expect(tiltDegrees(0, -60, 90)).toBeCloseTo(0);
  expect(tiltDegrees(0, 60, 270)).toBeCloseTo(0);
});

test("dipping the right side of the screen is a turn to the right", () => {
  expect(tiltDegrees(60, 20, 0)).toBeGreaterThan(5);
  expect(tiltDegrees(15, -60, 90)).toBeGreaterThan(5);
  expect(tiltDegrees(-15, 60, 270)).toBeGreaterThan(5);
  expect(tiltDegrees(-15, -60, 90)).toBeLessThan(-5);
});

test("steering starts past a small dead zone and stops at full steer", () => {
  expect(steerFromTilt(1, 26)).toBeCloseTo(0);
  expect(steerFromTilt(10, 26)).toBeGreaterThan(0.2);
  expect(steerFromTilt(-10, 26)).toBeLessThan(-0.2);
  expect(steerFromTilt(26, 26)).toBe(1);
  expect(steerFromTilt(-80, 26)).toBe(-1);
});
