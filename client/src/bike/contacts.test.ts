import * as THREE from "three";
import { expect, test } from "vitest";
import { BIKES, ROUTES } from "../content/catalog";
import { createRoad } from "../sim/road/road";
import { forkAngle, holdGrips, lookIntoBend, placeDashboard, restingRider } from "./contacts";

const { fit } = BIKES.get("matic");

test("hands rest evenly on both grips when the bike goes straight", () => {
  const rider = restingRider(fit);
  holdGrips(rider, fit, forkAngle(0, 10));
  expect(rider.leftHand.x).toBeCloseTo(-rider.rightHand.x);
  expect(rider.leftHand.z).toBeCloseTo(rider.rightHand.z);
});

test("steering right pulls the right hand back and pushes the left hand forward", () => {
  const rider = restingRider(fit);
  const straight = rider.rightHand.z;
  holdGrips(rider, fit, forkAngle(1, 0));
  expect(rider.rightHand.z).toBeGreaterThan(straight + 0.08);
  expect(rider.leftHand.z).toBeLessThan(straight - 0.08);
});

test("the rider looks towards the bend before it starts, and ahead when parked", () => {
  const road = createRoad(ROUTES.get("bukit-kopi"));
  const straightBeforeRightBend = 76;
  expect(road.at(straightBeforeRightBend).curvature).toBeLessThan(0.005);
  expect(lookIntoBend(road, straightBeforeRightBend, 0, 14)).toBeGreaterThan(0.1);
  expect(lookIntoBend(road, straightBeforeRightBend, 0, 0)).toBe(0);
});

test("the bars turn less at speed", () => {
  expect(Math.abs(forkAngle(1, 20))).toBeLessThan(Math.abs(forkAngle(1, 2)));
});

test("a grip moves exactly like a point fixed to the fork of the turned bike model", () => {
  const model = new THREE.Group();
  model.rotation.y = Math.PI;
  const fork = new THREE.Group();
  fork.position.set(0, 0.95, 0.4);
  const grip = new THREE.Object3D();
  grip.position.set(-0.32, 0.097, -0.19);
  model.add(fork.add(grip));

  const rider = restingRider(fit);
  const angle = forkAngle(-0.7, 3);
  fork.rotation.y = angle;
  model.updateMatrixWorld(true);
  holdGrips(rider, fit, angle);
  expect(rider.rightHand.distanceTo(grip.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1e-6);
});

test("a dashboard on the bars keeps its distance to the grips, and one on the body stays put", () => {
  const panel = new THREE.Object3D();
  const distanceToGripAt = (angle: number, turnsWithBars: boolean) => {
    const bikeFit = { ...fit, dashboard: { ...fit.dashboard, turnsWithBars } };
    const rider = restingRider(bikeFit);
    holdGrips(rider, bikeFit, angle);
    placeDashboard(panel, bikeFit, angle);
    return panel.position.distanceTo(rider.rightHand);
  };
  expect(distanceToGripAt(0.3, true)).toBeCloseTo(distanceToGripAt(0, true));
  distanceToGripAt(0.3, false);
  expect(panel.position.toArray()).toEqual(fit.dashboard.position);
  expect(panel.rotation.y).toBe(0);
});

test("holding the grips again does not add up", () => {
  const rider = restingRider(fit);
  for (let frame = 0; frame < 100; frame++) holdGrips(rider, fit, 0.3);
  holdGrips(rider, fit, 0);
  expect(rider.leftHand.distanceTo(restingRider(fit).leftHand)).toBeLessThan(1e-6);
});
