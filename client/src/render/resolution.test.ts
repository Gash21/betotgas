import { expect, test } from "vitest";
import { Resolution } from "./resolution";

function run(resolution: Resolution, seconds: number, checks = 20): number {
  for (let frame = 0; frame < checks * 60; frame++) resolution.measure(seconds);
  return resolution.pixelRatio;
}

test("a phone held at 30 FPS by battery saving stays sharp", () => {
  expect(run(new Resolution(3), 1 / 30)).toBe(2);
});

test("a slow phone gets a lower resolution, but never a blocky one", () => {
  expect(run(new Resolution(3), 1 / 20)).toBe(1.25);
  expect(run(new Resolution(1), 1 / 20)).toBe(1);
});

test("resolution returns after a slow spell", () => {
  const resolution = new Resolution(3);
  run(resolution, 1 / 20);
  expect(run(resolution, 1 / 60)).toBe(2);
});

test("it settles when the phone is only fast enough at a lower resolution", () => {
  const resolution = new Resolution(3);
  let changes = 0;
  for (let frame = 0; frame < 6000; frame++) {
    if (resolution.measure(resolution.pixelRatio > 1.6 ? 1 / 24 : 1 / 60)) changes++;
  }
  expect(changes).toBeLessThan(6);
  expect(resolution.pixelRatio).toBeLessThan(1.6);
});

test("one long hitch changes nothing", () => {
  const resolution = new Resolution(3);
  for (let frame = 0; frame < 60; frame++) resolution.measure(frame === 5 ? 3 : 1 / 60);
  expect(resolution.pixelRatio).toBe(2);
});
