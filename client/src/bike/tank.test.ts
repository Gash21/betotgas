import { expect, test } from "vitest";
import { Tank } from "./tank";

function ride(tank: Tank, metres: number, engineLoad: number, from = 0): void {
  for (let s = from; s < from + metres; s += 20) tank.burn(s, 20, engineLoad, 1);
}

test("hard riding empties the tank faster", () => {
  const [calm, hard] = [new Tank(), new Tank()];
  ride(calm, 5000, 0.2);
  ride(hard, 5000, 1);
  expect(calm.level).toBeLessThan(1);
  expect(hard.level).toBeLessThan(calm.level);
});

test("the tank runs low and never drops below empty", () => {
  const tank = new Tank();
  ride(tank, 20_000, 0.8);
  expect(tank.isLow).toBe(true);
  ride(tank, 40_000, 1, 20_000);
  expect(tank.level).toBe(0);
});

test("a new ride starts with a full tank, and getting up after a crash does not fill it", () => {
  const tank = new Tank();
  ride(tank, 5000, 1);
  const { level } = tank;
  tank.burn(4950, 0, 0, 1);
  expect(tank.level).toBe(level);
  tank.burn(0, 0, 0, 1);
  expect(tank.level).toBe(1);
});

test("pushing the bike backwards does not fill the tank", () => {
  const tank = new Tank();
  ride(tank, 5000, 1);
  const { level } = tank;
  tank.burn(4980, -1, 0, 5);
  expect(tank.level).toBe(level);
});
