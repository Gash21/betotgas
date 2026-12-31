import { expect, test } from "vitest";
import { tachometer } from "./dashboard";

const small = { idleRpm: 1500, limiterRpm: 9000, gears: 4 };
const fast = { idleRpm: 1500, limiterRpm: 14000, gears: 6 };

test("an engine that revs higher has a longer scale", () => {
  expect(tachometer(small, 0).bars).toBe(18);
  expect(tachometer(fast, 0).bars).toBe(28);
});

test("the scale shows idle at rest and is full at the limiter", () => {
  expect(tachometer(small, 0).lit).toBe(3);
  expect(tachometer(small, 1).lit).toBe(18);
  expect(tachometer(small, 1.2).lit).toBe(18);
});

test("only the top of the scale is red", () => {
  const { bars, redFrom } = tachometer(fast, 0.5);
  expect(redFrom).toBeGreaterThan(bars * 0.8);
  expect(redFrom).toBeLessThan(bars);
});
