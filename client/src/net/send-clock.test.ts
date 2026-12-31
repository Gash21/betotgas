import { expect, test } from "vitest";
import { placeAt, SendClock } from "./send-clock";

const TIMER_DELAYS = [0, 22, 4, 31, 0, 12, 28, 7, 33, 2, 18, 25, 0, 30, 9, 15, 27, 3, 20, 11];

test("states count as sent at even moments, though the timer runs late", () => {
  const clock = new SendClock();
  const moments = TIMER_DELAYS.map((delay, index) => clock.next(index * 100 + delay));
  for (let index = 1; index < moments.length; index++) {
    expect(Math.abs(moments[index]! - moments[index - 1]! - 100)).toBeLessThan(4);
  }
});

test("a clock that stood still starts again", () => {
  const clock = new SendClock();
  clock.next(0);
  expect(clock.next(5000)).toBe(5000);
});

test("a steady rider sends even places, whichever frame they were last drawn in", () => {
  const clock = new SendClock();
  const places = TIMER_DELAYS.map((delay, index) => {
    const now = index * 100 + delay;
    const frame = Math.floor(now / 33.3) * 33.3;
    return placeAt({ s: frame * 0.025, d: 0, heading: 0, speed: 25 }, frame, clock.next(now)).s;
  });
  for (let index = 1; index < places.length; index++) {
    expect(Math.abs(places[index]! - places[index - 1]! - 2.5)).toBeLessThan(0.1);
  }
});

test("a frame from long ago does not send the rider far ahead", () => {
  expect(placeAt({ s: 10, d: 0, heading: 0, speed: 20 }, 0, 60_000).s).toBe(12);
});
