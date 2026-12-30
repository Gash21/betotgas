import { expect, test } from "vitest";
import { pulseFor, Shaker } from "./pulse";

test("harder knocks shake longer, and the hardest one of a frame wins", () => {
  expect(pulseFor([])).toBe(0);
  const soft = pulseFor([{ kind: "bump", strength: 0.2 }]);
  const hard = pulseFor([{ kind: "bump", strength: 1 }]);
  expect(hard).toBeGreaterThan(soft);
  expect(pulseFor([{ kind: "bump", strength: 0.2 }, { kind: "bump", strength: 1 }, { kind: "lever", strength: 1 }])).toBe(hard);
});

test("a lever click does not cut off the shake of a crash", () => {
  const pulses: number[] = [];
  const shaker = new Shaker((milliseconds) => pulses.push(milliseconds));
  shaker.shake([{ kind: "crash", strength: 1 }], 0);
  shaker.shake([{ kind: "lever", strength: 1 }], 50);
  expect(pulses).toEqual([280]);
  shaker.shake([{ kind: "lever", strength: 1 }], 400);
  expect(pulses).toEqual([280, 10]);
});
