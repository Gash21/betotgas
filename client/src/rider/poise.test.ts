import { expect, test } from "vitest";
import { Poise, type RideFeel } from "./poise";

const COASTING: RideFeel = { speed: 0, throttle: 0, brake: 0, jolt: 0 };

function ride(poise: Poise, seconds: number, feel: (time: number) => Partial<RideFeel>, frame = 1 / 60) {
  const seen = [];
  for (let index = 0; index < Math.round(seconds / frame); index++) {
    poise.update({ ...COASTING, ...feel(index * frame) }, frame);
    seen.push({ ...poise.posture });
  }
  return seen;
}

test("the rider sits up at touring speed and lies low when racing", () => {
  const poise = new Poise();
  ride(poise, 3, () => ({ speed: 9, throttle: 0.4 }));
  expect(poise.posture.tuck).toBe(0);
  ride(poise, 5, () => ({ speed: 27, throttle: 1 }));
  expect(poise.posture.tuck).toBeGreaterThan(0.95);
});

test("the body falls back under throttle, goes forward under the brakes and comes to rest again", () => {
  const poise = new Poise();
  ride(poise, 2, (time) => ({ speed: 10 + 4 * time, throttle: 1 }));
  expect(poise.posture.sway).toBeLessThan(-0.03);
  ride(poise, 1.2, (time) => ({ speed: 18 - 7 * time, brake: 1 }));
  expect(poise.posture.sway).toBeGreaterThan(0.06);
  ride(poise, 3, () => ({ speed: 10 }));
  expect(Math.abs(poise.posture.sway)).toBeLessThan(0.002);
});

test("a hard bump lifts the rider a few centimetres off the seat, and they sit down again", () => {
  const poise = new Poise();
  const lifts = ride(poise, 1.5, (time) => ({ speed: 12, jolt: Math.max(1 - time * 5, 0) })).map(({ lift }) => lift);
  expect(Math.max(...lifts)).toBeGreaterThan(0.012);
  expect(Math.max(...lifts)).toBeLessThan(0.05);
  expect(Math.min(...lifts)).toBe(0);
  expect(lifts.at(-1)).toBeLessThan(0.001);
});

test("a new place on the road, a pause and a slow frame do not throw the rider around", () => {
  const poise = new Poise();
  ride(poise, 1, () => ({ speed: 25 }));
  ride(poise, 1, () => ({ speed: 0 }));
  expect(Math.abs(poise.posture.sway)).toBeLessThan(0.02);
  const before = { ...poise.posture };
  poise.update({ ...COASTING, speed: 20 }, 0);
  expect(poise.posture).toEqual(before);
  for (const { sway, lift, tuck } of ride(poise, 5, (time) => ({ speed: 5 * time, jolt: 1 }), 0.25)) {
    expect(Math.abs(sway)).toBeLessThan(0.2);
    expect(lift).toBeLessThan(0.05);
    expect(tuck).toBeLessThanOrEqual(1);
  }
});

test("the rider waves at a standstill with the brakes held, as at the start and at the parking spot", () => {
  const poise = new Poise();
  let highest = 0;
  ride(poise, 3, () => {
    highest = Math.max(highest, poise.posture.gesture!.wave);
    return { brake: 1 };
  });
  expect(highest).toBe(1);
});
