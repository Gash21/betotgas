import * as THREE from "three";
import { expect, test } from "vitest";
import { ControlParts, type Controls } from "./controls";

const RESTING: Controls = { engineLoad: 0, clutch: 0, gearPedal: 0, frontBrake: 0, rearBrake: 0 };

function bikeWith(isScooter: boolean) {
  const bike = new THREE.Group();
  const names = ["lever_left", "lever_right", ...(isScooter ? [] : ["gear_pedal", "brake_pedal"])];
  const [left, right, gear, brake] = names.map((name) => {
    const part = new THREE.Group();
    part.name = name;
    bike.add(part);
    return part;
  });
  return { left: left!, right: right!, gear, brake, parts: new ControlParts(bike, isScooter) };
}

test("the left lever brakes the rear on a scooter and is the clutch on a bike with gears", () => {
  const scooter = bikeWith(true);
  scooter.parts.update({ ...RESTING, rearBrake: 1 }, 1);
  expect(scooter.left.rotation.y).toBeGreaterThan(0.2);

  const manual = bikeWith(false);
  manual.parts.update({ ...RESTING, rearBrake: 1 }, 1);
  expect(manual.left.rotation.y).toBe(0);
  expect(manual.brake!.rotation.x).toBeGreaterThan(0.1);
  expect(manual.parts.hold.rightToe).toBeLessThan(0);
  manual.parts.update({ ...RESTING, clutch: 1 }, 1);
  expect(manual.left.rotation.y).toBeGreaterThan(0.2);
});

test("the fingers are out before the lever moves, and close with it", () => {
  const { parts, right } = bikeWith(true);
  parts.update({ ...RESTING, frontBrake: 1 }, 0.01);
  expect(parts.hold.rightFingers).toBeLessThan(0.2);
  expect(right.rotation.y).toBeGreaterThan(-0.05);
  parts.update({ ...RESTING, frontBrake: 0.1 }, 1);
  const justTouching = parts.hold.rightFingers;
  parts.update({ ...RESTING, frontBrake: 1 }, 1);
  expect(parts.hold.rightFingers).toBeLessThan(justTouching);
  expect(right.rotation.y).toBeLessThan(-0.2);
  parts.update(RESTING, 1);
  expect(parts.hold.rightFingers).toBe(0);
  expect(right.rotation.y).toBeCloseTo(0);
});

test("the toes follow the gear pedal both ways", () => {
  const { parts, gear } = bikeWith(false);
  for (const way of [1, -1]) {
    parts.update({ ...RESTING, gearPedal: way }, 0.01);
    expect(Math.sign(parts.hold.leftToe)).toBe(way);
    expect(Math.sign(gear!.rotation.x)).toBe(-way);
  }
});

test("a paused game holds everything still", () => {
  const { parts, right } = bikeWith(true);
  parts.update({ ...RESTING, frontBrake: 1, engineLoad: 1 }, 0);
  expect(parts.hold).toMatchObject({ rightFingers: 0, throttle: 0 });
  expect(right.rotation.y).toBeCloseTo(0);
});
