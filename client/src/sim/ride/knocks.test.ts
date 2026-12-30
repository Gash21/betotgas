import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { createRoad } from "../road/road";
import { startingState, step, STEP_SECONDS, type RideInput, type RideState } from "./bike";
import { Knocks, type KnockKind } from "./knocks";
import { telemetryOf } from "./telemetry";

const road = createRoad(ROUTES.get("bukit-kopi"));
const coast: RideInput = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };
const STEPS_PER_FRAME = 2;

/** The knocks of a ride, read once a frame like the game does. */
function ride(bike: string, seconds: number, from: Partial<RideState>, input: Partial<RideInput>) {
  const { tuning } = BIKES.get(bike);
  const knocks = new Knocks();
  let state: RideState = { ...startingState(), ...from };
  let gearChanges = 0;
  const heard: KnockKind[] = [];
  for (let frame = 0; frame < seconds / STEP_SECONDS / STEPS_PER_FRAME; frame++) {
    for (let count = 0; count < STEPS_PER_FRAME; count++) {
      const { gear } = state;
      state = step(state, { ...coast, ...input }, road, tuning);
      if (state.gear !== gear) gearChanges++;
    }
    heard.push(...knocks.read(telemetryOf(state, { ...coast, ...input }, road, tuning)).map(({ kind }) => kind));
  }
  return { heard, gearChanges, count: (kind: KnockKind) => heard.filter((other) => other === kind).length };
}

test("every gear knocks once, and a scooter has none to knock", () => {
  const manual = ride("adventure", 6, { s: 30 }, { throttle: 1 });
  expect(manual.gearChanges).toBeGreaterThan(0);
  expect(manual.count("gear")).toBe(manual.gearChanges);
  expect(ride("matic", 6, { s: 30 }, { throttle: 1 }).count("gear")).toBe(0);
});

test("a speed bump knocks for each wheel, and a smooth road stays quiet", () => {
  const { count } = ride("matic", 1, { s: 331, speed: 10 }, {});
  expect(count("bump")).toBeGreaterThanOrEqual(2);
  expect(count("bump")).toBeLessThanOrEqual(6);
  expect(ride("matic", 1, { s: 100, speed: 10 }, {}).heard).toEqual([]);
});

test("a lever clicks when it is pulled and when it goes back", () => {
  const knocks = new Knocks();
  const { tuning } = BIKES.get("matic");
  const read = (frontBrake: number) =>
    knocks.read(telemetryOf({ ...startingState(100), speed: 10 }, { ...coast, frontBrake }, road, tuning));
  expect(read(0)).toEqual([]);
  const [pulled] = read(0.5);
  expect(read(1)).toEqual([]);
  const [released] = read(0);
  expect([pulled!.kind, released!.kind]).toEqual(["lever", "lever"]);
  expect(released!.strength).toBeLessThan(pulled!.strength);
});

test("a fall knocks once, harder at speed", () => {
  const fall = (speed: number) => {
    const knocks = new Knocks();
    const down = telemetryOf({ ...startingState(100), speed, crashSecondsLeft: 1 }, coast, road, BIKES.get("matic").tuning);
    const [first] = knocks.read(down);
    expect(knocks.read(down)).toEqual([]);
    return first!;
  };
  expect(fall(12)).toMatchObject({ kind: "crash" });
  expect(fall(12).strength).toBeGreaterThan(fall(5).strength);
});
