import { afterEach, expect, test, vi } from "vitest";
import { Dashboard, tachometer, type Readings } from "./dashboard";

afterEach(() => vi.unstubAllGlobals());

test("the dashboard is drawn again only when something on it changes", () => {
  const fillText = vi.fn();
  const context = new Proxy({ fillText } as Record<string, unknown>, { get: (target, name) => target[String(name)] ?? (() => {}) });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  const dashboard = new Dashboard(0.14, 0.075, small);
  const readings: Readings = {
    kilometresPerHour: 40, engineSpeed: 0.5, gear: 3, fuel: 0.9, time: "07:45",
    isLeftLit: false, isRightLit: false, isHighBeam: false, isFuelLow: false, hasStalled: false, isSliding: false,
  };
  const isDrawnFor = (change: Partial<Readings>) => {
    fillText.mockClear();
    dashboard.show({ ...readings, ...change });
    return fillText.mock.calls.length > 0;
  };
  expect(isDrawnFor({})).toBe(true);
  expect(isDrawnFor({ fuel: 0.899, engineSpeed: 0.5001 })).toBe(false);
  expect(isDrawnFor({ time: "07:46" })).toBe(true);
  expect(isDrawnFor({ time: "07:46", isSliding: true })).toBe(true);
  expect(isDrawnFor({ time: "07:46", isSliding: true, fuel: 0.5 })).toBe(true);
});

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
