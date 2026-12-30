import { expect, test } from "vitest";
import type { Telemetry } from "../sim/ride/telemetry";
import { brakeRub, knockSamples } from "./knock-voice";
import { tyreLevels } from "./tyre-voice";

const riding: Telemetry = {
  speed: 12, engineSpeed: 0.4, engineLoad: 0, engineBraking: 0, clutch: 0, gearPedal: 0, frontBrake: 0, rearBrake: 0,
  frontSlip: 0, rearSlip: 0, gripUse: 0.3, pegScrape: 0, frontJolt: 0, rearJolt: 0, barrierScrape: 0, isDown: false,
  surface: "dry",
};

test("every knock starts loud, fades out and never clips", () => {
  for (const kind of ["gear", "lever", "bump", "crash"] as const) {
    const samples = knockSamples(kind, 24_000, () => 0.8);
    const loudest = (part: Float32Array) => Math.max(...part.map(Math.abs));
    expect(loudest(samples), kind).toBeCloseTo(1);
    expect(loudest(samples.slice(-samples.length / 10)), kind).toBeLessThan(0.1);
    expect(Math.abs(samples.at(-1)!), kind).toBeLessThan(0.01);
  }
});

test("the pads rub while the bike brakes, and not at a standstill or on the ground", () => {
  expect(brakeRub(riding)).toBe(0);
  expect(brakeRub({ ...riding, frontBrake: 1 })).toBeGreaterThan(0.4);
  expect(brakeRub({ ...riding, frontBrake: 1, speed: 0 })).toBe(0);
  expect(brakeRub({ ...riding, frontBrake: 1, isDown: true })).toBe(0);
});

test("metal scrapes along the barrier and under a bike on its side", () => {
  expect(tyreLevels(riding).scrape).toBe(0);
  expect(tyreLevels({ ...riding, barrierScrape: 0.8 }).scrape).toBeCloseTo(0.8);
  const sliding = tyreLevels({ ...riding, isDown: true }).scrape;
  expect(sliding).toBeGreaterThan(0.5);
  expect(tyreLevels({ ...riding, isDown: true, surface: "verge" }).scrape).toBeLessThan(sliding);
  expect(tyreLevels({ ...riding, isDown: true, speed: 0 }).scrape).toBe(0);
});
