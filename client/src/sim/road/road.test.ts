import { expect, test } from "vitest";
import { ROUTES } from "../../content/catalog";
import { createRoad } from "./road";

const road = createRoad(ROUTES.get("bukit-kopi"));

test("one metre of road is one metre in the world", () => {
  for (let s = 0; s < road.length - 1; s += 7) {
    const here = road.at(s);
    const next = road.at(s + 1);
    expect(Math.hypot(next.x - here.x, next.z - here.z)).toBeCloseTo(1, 2);
  }
});

test("positive d is on the rider's right", () => {
  const start = road.at(0);
  expect(start.heading).toBe(0);
  expect(road.toWorld(0, 2).x).toBeCloseTo(start.x + 2);
});

test("the road never runs close to an earlier part of itself", () => {
  for (let s = 0; s < road.length; s += 10) {
    for (let later = s + 100; later < road.length; later += 10) {
      const a = road.at(s);
      const b = road.at(later);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(40);
    }
  }
});

test("bumps, rain and the verge change the surface", () => {
  expect(road.bumpHeight(road.route.speedBumps[0]!)).toBeCloseTo(0.06);
  expect(road.bumpHeight(100)).toBe(0);
  expect(road.gripAt(100, 0)).toBe(1);
  expect(road.gripAt(road.route.wetZone.start + 10, 0)).toBeLessThan(1);
  expect(road.gripAt(100, 4)).toBeLessThan(1);
});
