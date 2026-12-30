import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../../content/catalog";
import { createRoad } from "../road/road";
import { startingState, type RideInput } from "./bike";
import { telemetryOf } from "./telemetry";

const road = createRoad(ROUTES.get("bukit-kopi"));
const { tuning } = BIKES.get("matic");
const coast: RideInput = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };
const read = (state = {}, input = {}) =>
  telemetryOf({ ...startingState(100), speed: 12, ...state }, { ...coast, ...input }, road, tuning);

test("a closed throttle brakes with the engine and an open one pulls", () => {
  expect(read()).toMatchObject({ engineBraking: 1, engineLoad: 0 });
  expect(read({}, { throttle: 1 })).toMatchObject({ engineBraking: 0, engineLoad: 1 });
  expect(read({ speed: 0 })).toMatchObject({ engineSpeed: 0, engineBraking: 0 });
});

test("engine speed rises with road speed and throttle, up to the limiter", () => {
  expect(read({ speed: 20 }).engineSpeed).toBeGreaterThan(read({ speed: 10 }).engineSpeed);
  expect(read({}, { throttle: 1 }).engineSpeed).toBeGreaterThan(read().engineSpeed);
  expect(read({ speed: 90 }, { throttle: 1 }).engineSpeed).toBe(1);
});

test("a fallen bike makes no power", () => {
  expect(read({ crashSecondsLeft: 1 }, { throttle: 1 })).toMatchObject({ engineLoad: 0, engineBraking: 0 });
});

test("the surface follows the road", () => {
  expect(read().surface).toBe("dry");
  expect(read({ s: road.route.wetZone.start + 5 }).surface).toBe("wet");
  expect(read({ d: 4 }).surface).toBe("verge");
});
