import { expect, test } from "vitest";
import { steerFromTilt } from "./tilt";

test("a level phone goes straight in every screen rotation", () => {
  expect(steerFromTilt(60, 0, 0)).toBeCloseTo(0);
  expect(steerFromTilt(0, -60, 90)).toBeCloseTo(0);
  expect(steerFromTilt(0, 60, 270)).toBeCloseTo(0);
});

test("dipping the right side of the screen steers right", () => {
  expect(steerFromTilt(60, 20, 0)).toBeGreaterThan(0.2);
  expect(steerFromTilt(15, -60, 90)).toBeGreaterThan(0.2);
  expect(steerFromTilt(-15, 60, 270)).toBeGreaterThan(0.2);
  expect(steerFromTilt(-15, -60, 90)).toBeLessThan(-0.2);
});

test("a big tilt stops at full steer", () => {
  expect(steerFromTilt(0, 80, 0)).toBe(1);
});
