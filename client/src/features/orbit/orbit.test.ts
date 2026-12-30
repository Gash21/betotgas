import { Vector3 } from "three";
import { expect, test } from "vitest";
import { ROUTES } from "../../content/catalog";
import { createRoad } from "../../sim/road/road";
import { lowestCamera, Orbit } from "./orbit";

const road = createRoad(ROUTES.get(undefined));
const target = new Vector3(10, 5, -20);

function placed(orbit: Orbit, heading: number): Vector3 {
  const camera = new Vector3();
  orbit.place(camera, target, heading);
  return camera;
}

test("looking around on pause starts where the camera already was", () => {
  const orbit = new Orbit();
  for (const heading of [0, 1.2, -2.8]) {
    const before = new Vector3(12, 6.5, -17);
    orbit.startFrom(before, target, heading);
    expect(placed(orbit, heading).distanceTo(before)).toBeLessThan(1e-9);
  }
});

test("from the cockpit it starts behind the bike", () => {
  const orbit = new Orbit();
  orbit.startFrom(target.clone().add(new Vector3(0, 0.7, 0)), target, 0);
  const camera = placed(orbit, 0);
  expect(camera.z).toBeGreaterThan(target.z + 2);
  expect(camera.x).toBeCloseTo(target.x);
});

test("dragging and zooming stay within reach", () => {
  const orbit = new Orbit();
  orbit.drag(0, 10_000);
  orbit.zoom(1000);
  const above = placed(orbit, 0);
  expect(above.distanceTo(target)).toBeCloseTo(1.8);
  expect(above.y).toBeGreaterThan(target.y);
  orbit.drag(0, -10_000);
  orbit.zoom(0.001);
  expect(placed(orbit, 0).distanceTo(target)).toBeCloseTo(6);
});

test("the scene follows the finger", () => {
  const orbit = new Orbit();
  orbit.turn = 0;
  orbit.drag(50, 0);
  expect(placed(orbit, 0).x).toBeLessThan(target.x);
});

test("the camera stays above the road and the cliff", () => {
  for (let s = 20; s < road.length - 20; s += 37) {
    const middle = road.toWorld(s, 0);
    expect(lowestCamera(road, s, middle.x, middle.z)).toBeCloseTo(middle.y + 0.3, 1);
    const cliff = road.toWorld(s, 10);
    expect(lowestCamera(road, s, cliff.x, cliff.z)).toBeGreaterThan(cliff.y + 1.5);
  }
});
