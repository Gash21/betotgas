import { expect, test } from "vitest";
import { steerFromSlide } from "./sensitivity";

test("a higher sensitivity steers more for the same slide, to both sides", () => {
  const [low, medium, high] = (["low", "medium", "high"] as const).map((level) => steerFromSlide(0.5, level));
  expect(low!).toBeLessThan(medium!);
  expect(medium!).toBeLessThan(high!);
  expect(steerFromSlide(-0.5, "low")).toBe(-low!);
});

test("full steer stays in reach at every sensitivity", () => {
  for (const level of ["low", "medium", "high"] as const) {
    expect(steerFromSlide(1, level)).toBe(1);
    expect(steerFromSlide(0, level)).toBeCloseTo(0);
  }
});
