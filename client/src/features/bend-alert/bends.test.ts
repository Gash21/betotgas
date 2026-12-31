import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { createRoad } from "../../sim/road/road";
import { alertFor, bendsOn, calmSpeed } from "./bends";

const { tuning } = BIKES.get("matic");
const puncak = createRoad(ROUTES.get("puncak"));
const bends = bendsOn(puncak);
const isAlone = (index: number) => bends[index]!.start - (bends[index - 1]?.peak ?? 0) > 80;
const hairpin = bends.find(({ radius }, index) => radius < 30 && isAlone(index))!;
const wide = bends.find(({ radius }, index) => radius > 55 && isAlone(index) && (bends[index + 1]?.start ?? Infinity) - bends[index]!.peak > 80)!;
const before = (bend: { start: number }, metres: number, speed: number) => ({ s: bend.start - metres, speed });

test("Puncak has many sharp bends and Bukit Kopi has none", () => {
  expect(bends.filter(({ radius }) => radius <= 45).length).toBeGreaterThan(20);
  expect(bendsOn(createRoad(ROUTES.get("bukit-kopi"))).filter(({ radius }) => radius <= 45)).toEqual([]);
});

test("a bend turns to the side the road turns to", () => {
  for (const { peak, side } of bends) expect(puncak.at(peak).curvature > 0).toBe(side === "right");
});

test("a calm rider sees a sharp bend coming without being told to brake", () => {
  expect(alertFor(bends, puncak, before(hairpin, 20, 8), tuning)).toMatchObject({ bend: hairpin, metres: 20, isTooFast: false });
});

test("a rider who is too fast for a bend is told to brake", () => {
  expect(alertFor(bends, puncak, before(hairpin, 15, 25), tuning)).toMatchObject({ bend: hairpin, isTooFast: true });
});

test("a wide bend only matters at speed", () => {
  expect(alertFor(bends, puncak, before(wide, 5, 10), tuning)).toBeNull();
  expect(alertFor(bends, puncak, before(wide, 5, 32), tuning)).toMatchObject({ bend: wide, isTooFast: true });
});

test("nothing is shown at walking pace or past the tightest point", () => {
  expect(alertFor(bends, puncak, before(hairpin, 10, 1), tuning)).toBeNull();
  expect(alertFor(bends, puncak, { s: hairpin.peak + 1, speed: 6 }, tuning)?.bend).not.toBe(hairpin);
});

test("less grip asks for a lower speed", () => {
  expect(calmSpeed(hairpin, puncak, { ...tuning, tyreGrip: 0.5 })).toBeLessThan(calmSpeed(hairpin, puncak, tuning));
});
