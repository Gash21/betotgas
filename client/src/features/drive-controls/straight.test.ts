import { expect, test } from "vitest";
import { nearestStraight, STRAIGHT_POSITIONS } from "./straight";

test("every straight position can be saved", () => {
  for (const tilt of [0, -0.4, 0.4, 12.6, -12.6, 45, 88, -88]) expect(STRAIGHT_POSITIONS).toContain(nearestStraight(tilt));
});

test("the straight position is where the phone is held, to the nearest degree", () => {
  expect(nearestStraight(12.6)).toBe("13");
  expect(nearestStraight(-7.2)).toBe("-7");
  expect(nearestStraight(80)).toBe("45");
});
