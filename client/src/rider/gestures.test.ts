import { expect, test } from "vitest";
import { Gestures, type Halt } from "./gestures";

const STILL: Halt = { speed: 0, throttle: 0 };

function wait(gestures: Gestures, seconds: number, halt: Partial<Halt> = {}, frame = 1 / 60) {
  const seen = [];
  for (let index = 0; index < Math.round(seconds / frame); index++) {
    gestures.update({ ...STILL, ...halt }, frame, false);
    seen.push({ ...gestures.shown });
  }
  return seen;
}

test("the foot goes down at a stop and back up when the bike pulls away", () => {
  const gestures = new Gestures();
  wait(gestures, 1, { speed: 5 });
  expect(gestures.shown.footDown).toBe(0);
  const feet = wait(gestures, 0.5).map(({ footDown }) => footDown);
  expect(feet[0]).toBeLessThan(0.1);
  expect(feet.at(-1)).toBe(1);
  wait(gestures, 0.6, { speed: 2 });
  expect(gestures.shown.footDown).toBe(0);
});

test("the foot does not hop at a walking pace", () => {
  const gestures = new Gestures();
  wait(gestures, 1);
  for (const speed of [0.7, 1, 0.9, 1.1]) wait(gestures, 0.3, { speed });
  expect(gestures.shown.footDown).toBe(1);
  wait(gestures, 1, { speed: 2 });
  wait(gestures, 1, { speed: 1 });
  expect(gestures.shown.footDown).toBe(0);
});

test("a rider who waits waves for a few seconds, and again much later", () => {
  const gestures = new Gestures();
  const waiting = wait(gestures, 20);
  const waving = waiting.map(({ wave }) => wave > 0.5);
  const starts = waving.flatMap((isWaving, index) => (isWaving && !waving[index - 1] ? [index / 60] : []));
  expect(starts).toHaveLength(2);
  expect(starts[0]).toBeGreaterThan(1);
  expect(starts[1]! - starts[0]!).toBeCloseTo(14, 0);
  expect(waving.filter(Boolean).length / 60).toBeLessThan(6);
  const swings = waiting.filter(({ wave }) => wave === 1).map(({ waveSwing }) => waveSwing);
  expect(Math.max(...swings)).toBeGreaterThan(0.9);
  expect(Math.min(...swings)).toBeLessThan(-0.9);
});

test("the hand stays on the bars while the bike moves, and is back at once for the throttle", () => {
  const gestures = new Gestures();
  for (const halt of [{ speed: 10 }, { speed: 0.3 }]) {
    expect(Math.max(...wait(gestures, 5, halt).map(({ wave }) => wave))).toBe(0);
  }
  wait(gestures, 2.5);
  expect(gestures.shown.wave).toBe(1);
  wait(gestures, 0.2, { throttle: 1 });
  expect(gestures.shown.wave).toBe(0);
});

test("a bike that is put somewhere else has the foot in place at once, and slow frames stay within bounds", () => {
  const gestures = new Gestures();
  gestures.update(STILL, 1 / 60, true);
  expect(gestures.shown.footDown).toBe(1);
  gestures.update({ ...STILL, speed: 12 }, 1 / 60, true);
  expect(gestures.shown.footDown).toBe(0);
  for (const { footDown, wave } of wait(gestures, 20, {}, 0.25)) {
    for (const share of [footDown, wave]) {
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
  }
});

test("the planted foot keeps its place on the road while the rider pushes the bike back", () => {
  const gestures = new Gestures();
  wait(gestures, 1);
  const frame = 1 / 60;
  const steps = wait(gestures, 2, { speed: -1 }, frame);
  const planted = steps.filter(({ strideLift }, index) => index > 0 && strideLift === 0 && steps[index - 1]!.strideLift === 0);
  expect(planted.length).toBeGreaterThan(steps.length / 2);
  for (const step of planted) expect(step.stride - steps[steps.indexOf(step) - 1]!.stride).toBeCloseTo(frame);
  expect(steps.some(({ strideLift }) => strideLift > 0.05)).toBe(true);
  expect(steps.every(({ wave }) => wave === 0)).toBe(true);
  wait(gestures, 0.5);
  expect(gestures.shown).toMatchObject({ stride: 0, strideLift: 0 });
});
