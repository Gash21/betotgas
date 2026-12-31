import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { autopilotInput } from "../../sim/ride/autopilot";
import { startingState, step } from "../../sim/ride/bike";
import { createRoad, LANE_CENTER, TARMAC_HALF_WIDTH } from "../../sim/road/road";
import { alertFor, type Bend, bendsOn, highestSpeed, isSharp, shapeOf } from "./bends";

const { tuning } = BIKES.get("matic");
const puncak = createRoad(ROUTES.get("puncak"));
const bends = bendsOn(puncak);
const isAlone = (index: number) => bends[index]!.start - (bends[index - 1]?.peak ?? 0) > 80;
const hairpin = bends.find((bend, index) => shapeOf(bend) === "hairpin" && bend.radius < 30 && isAlone(index))!;
const before = (bend: Bend, metres: number, speed: number) => ({ s: bend.start - metres, speed });

/** Rides into the bend at one speed, without braking, and says if the bike stays on the road. */
function holds(bend: Bend, speed: number): boolean {
  let ride = { ...startingState(bend.start - 30), d: LANE_CENTER };
  while (ride.s < bend.peak + 10) {
    const input = autopilotInput({ ...ride, speed }, puncak, tuning, 99);
    ride = step({ ...ride, speed }, { ...input, throttle: 0.3, frontBrake: 0, rearBrake: 0 }, puncak, tuning);
    if (ride.crashSecondsLeft > 0 || Math.abs(ride.d) > TARMAC_HALF_WIDTH) return false;
  }
  return true;
}

test("Puncak has many sharp bends and Bukit Kopi has none", () => {
  expect(bends.filter(isSharp).length).toBeGreaterThan(20);
  expect(bendsOn(createRoad(ROUTES.get("bukit-kopi"))).filter(isSharp)).toEqual([]);
});

test("a bend turns to the side the road turns to", () => {
  for (const { peak, side } of bends) expect(puncak.at(peak).curvature > 0).toBe(side === "right");
});

test("the bike holds every sharp bend at the speed the warning allows, and runs wide in most of them a little above it", () => {
  const sharp = bends.filter((bend, index) => isSharp(bend) && isAlone(index));
  expect(sharp.length).toBeGreaterThan(5);
  for (const bend of sharp) expect(holds(bend, highestSpeed(bend, puncak, tuning))).toBe(true);
  const tooFast = sharp.filter((bend) => !holds(bend, highestSpeed(bend, puncak, tuning) * 1.3));
  expect(tooFast.length / sharp.length).toBeGreaterThan(0.7);
});

test("a calm rider sees a sharp bend coming without being told to brake", () => {
  expect(alertFor(bends, puncak, before(hairpin, 20, 10), tuning)).toEqual({ bend: hairpin, isTooFast: false });
});

test("a rider who is too fast for a bend is told to brake", () => {
  expect(alertFor(bends, puncak, before(hairpin, 10, 28), tuning)).toMatchObject({ bend: hairpin, isTooFast: true });
});

test("nothing is shown at walking pace or past the tightest point", () => {
  expect(alertFor(bends, puncak, before(hairpin, 10, 1), tuning)).toBeNull();
  expect(alertFor(bends, puncak, { s: hairpin.peak + 1, speed: 6 }, tuning)?.bend).not.toBe(hairpin);
});

test("less grip asks for a lower speed", () => {
  expect(highestSpeed(hairpin, puncak, { ...tuning, tyreGrip: 0.5 })).toBeLessThan(highestSpeed(hairpin, puncak, tuning));
});
