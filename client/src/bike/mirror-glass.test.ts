import { PerspectiveCamera, Vector3 } from "three";
import { expect, test } from "vitest";
import { mirrorUvs } from "./mirror-glass";

/** Inner and outer edge of each mirror. The model faces +z, so the left mirror is at positive x. */
const [leftInner, leftOuter, rightInner, rightOuter] = (() => {
  const uvs = mirrorUvs([0.28, 1.2, 0.35, 0.41, 1.3, 0.35, -0.28, 1.2, 0.35, -0.41, 1.3, 0.35]);
  return [0, 1, 2, 3].map((vertex) => ({ u: uvs[vertex * 2]!, v: uvs[vertex * 2 + 1]! }));
})() as [Corner, Corner, Corner, Corner];
interface Corner { u: number; v: number }

/** Where something behind the bike lands in the rear view. The bike faces -z here, so its left is at negative x. */
function seenAt(x: number): number {
  const camera = new PerspectiveCamera(25, 3.2, 0.1, 100);
  camera.rotation.y = Math.PI;
  camera.updateMatrixWorld();
  return new Vector3(x, 0, 10).project(camera).x / 2 + 0.5;
}

test("a friend behind on the left shows in the left mirror only", () => {
  const u = seenAt(-4);
  expect(u).toBeGreaterThan(leftInner.u);
  expect(u).toBeLessThan(leftOuter.u);
  expect(u).toBeGreaterThan(rightInner.u);
});

test("a friend behind on the right shows in the right mirror only", () => {
  const u = seenAt(4);
  expect(u).toBeLessThan(rightInner.u);
  expect(u).toBeGreaterThan(rightOuter.u);
  expect(u).toBeLessThan(leftInner.u);
});

test("the mirrors share the middle and stay upright inside the picture", () => {
  expect(leftInner.u).toBeLessThan(0.5);
  expect(rightInner.u).toBeGreaterThan(0.5);
  for (const { u, v } of [leftInner, leftOuter, rightInner, rightOuter]) {
    expect(Math.min(u, v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(u, v)).toBeLessThanOrEqual(1.000001);
  }
  expect(leftOuter.v).toBeGreaterThan(leftInner.v);
});
