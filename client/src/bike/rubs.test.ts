import * as THREE from "three";
import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../content/catalog";
import { startingState, type RideState } from "../sim/ride/bike";
import { telemetryOf } from "../sim/ride/telemetry";
import { createRoad } from "../sim/road/road";
import { Rubs } from "./rubs";
import type { Thrown } from "./thrown";

const road = createRoad(ROUTES.get("bukit-kopi"));
const { fit, tuning } = BIKES.get("matic");
const coast = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };
const rider = { hips: new THREE.Vector3(), place: { s: 100, d: 4 }, height: 0.12, speed: 9, heading: 0 };

function setUp(sliding: Thrown["sliding"] = null) {
  const root = new THREE.Group();
  const leaning = new THREE.Group();
  root.position.set(5, 2, 7);
  root.add(leaning);
  const rubs = new Rubs(root, leaning, fit, 0.66, { sliding } as Thrown);
  return (change: Partial<RideState>) => {
    const state = { ...startingState(100), speed: 12, ...change };
    leaning.rotation.z = -state.lean;
    root.updateMatrixWorld(true);
    return rubs.read(state, telemetryOf(state, coast, road, tuning), road);
  };
}

test("a bike that rolls along rubs on nothing", () => {
  expect(setUp()({})).toEqual([]);
});

test("only the wheel that slips smokes", () => {
  const rubs = setUp()({ rearSlide: 0.8 });
  expect(rubs.map(({ kind }) => kind)).toEqual(["tyre"]);
  expect(rubs[0]!.place.z).toBeCloseTo(7.66);
});

test("a bump throws grit once and not again while the jolt fades", () => {
  const read = setUp();
  expect(read({ frontJolt: 0.6 }).map(({ kind }) => kind)).toEqual(["hit"]);
  expect(read({ frontJolt: 0.5 })).toEqual([]);
  expect(read({ frontJolt: 0 })).toEqual([]);
  expect(read({ frontJolt: 0.4 })).toHaveLength(1);
});

test("a fallen bike rubs on its low side, on the road", () => {
  for (const lean of [-1.35, 1.35]) {
    const rubs = setUp()({ lean, crashSecondsLeft: 2 });
    expect(rubs.map(({ kind }) => kind)).toEqual(["metal", "metal"]);
    for (const { place } of rubs) {
      expect((place.x - 5) * Math.sign(lean)).toBeGreaterThan(0.2);
      expect(place.y).toBeCloseTo(2.04);
    }
  }
});

test("the rider on the ground rubs on the surface under them, not under the bike", () => {
  const read = setUp(rider);
  const cloth = read({ lean: 1.35, crashSecondsLeft: 2 }).find(({ kind }) => kind === "cloth");
  expect(cloth).toMatchObject({ surface: "verge", speed: 9 });
  expect(setUp({ ...rider, height: 0.8 })({ lean: 1.35, crashSecondsLeft: 2 }).some(({ kind }) => kind === "cloth")).toBe(false);
});

test("the barrier throws sparks from the side that touches it", () => {
  const [rail] = setUp()({ d: 4.6, barrierTouch: 1 });
  expect(rail).toMatchObject({ kind: "rail" });
  expect(rail!.place.x).toBeGreaterThan(5);
});
