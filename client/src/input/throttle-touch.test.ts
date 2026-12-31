import { describe, expect, it } from "vitest";
import { FULL_RANGE_PIXELS, ThrottleTouch } from "./throttle-touch";

describe("ThrottleTouch", () => {
  it("opens fully on a press without a slide", () => {
    const touch = new ThrottleTouch(1, 300);
    expect(touch.throttle).toBe(1);
    touch.moveTo(300);
    expect(touch.throttle).toBe(1);
  });

  it("slides down to ease off and shut, and back up to full", () => {
    const touch = new ThrottleTouch(1, 300);
    touch.moveTo(300 + FULL_RANGE_PIXELS / 4);
    expect(touch.throttle).toBeCloseTo(0.75);
    touch.moveTo(300 + FULL_RANGE_PIXELS);
    expect(touch.throttle).toBe(0);
    touch.moveTo(300);
    expect(touch.throttle).toBe(1);
  });

  it("answers at once when a finger that went too far turns back", () => {
    const touch = new ThrottleTouch(1, 300);
    touch.moveTo(100);
    expect(touch.throttle).toBe(1);
    touch.moveTo(100 + FULL_RANGE_PIXELS / 2);
    expect(touch.throttle).toBeCloseTo(0.5);
    touch.moveTo(380);
    expect(touch.throttle).toBe(0);
    touch.moveTo(380 - FULL_RANGE_PIXELS / 2);
    expect(touch.throttle).toBeCloseTo(0.5);
  });
});
