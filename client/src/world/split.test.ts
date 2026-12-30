import * as THREE from "three";
import { expect, test } from "vitest";
import { splitGeometry, splitLargeMeshes } from "./split";

const ground = () => new THREE.PlaneGeometry(400, 400, 40, 40).rotateX(-Math.PI / 2);

test("every triangle ends up in exactly one part", () => {
  const whole = ground();
  const parts = splitGeometry(whole, 100);
  const triangles = (geometry: THREE.BufferGeometry) =>
    Array.from({ length: geometry.index!.count / 3 }, (_, index) => [0, 1, 2].map((corner) => geometry.index!.getX(index * 3 + corner)).join());
  expect(parts.length).toBeGreaterThan(10);
  expect(parts.flatMap(triangles).sort()).toEqual(triangles(whole).sort());
});

test("a part knows its own size, and shares the vertices", () => {
  const whole = ground();
  for (const part of splitGeometry(whole, 100)) {
    expect(part.boundingSphere!.radius).toBeLessThan(100);
    expect(part.getAttribute("position")).toBe(whole.getAttribute("position"));
  }
});

test("only big meshes are cut, and the parts keep how they are drawn", () => {
  const root = new THREE.Group();
  const small = new THREE.Mesh(new THREE.BoxGeometry());
  const large = new THREE.Mesh(ground(), new THREE.MeshBasicMaterial());
  large.renderOrder = -2;
  large.receiveShadow = true;
  root.add(small, large);
  splitLargeMeshes(root);
  expect(root.children).toContain(small);
  expect(root.children).not.toContain(large);
  for (const part of root.children.slice(1) as THREE.Mesh[]) {
    expect([part.renderOrder, part.receiveShadow, part.material]).toEqual([-2, true, large.material]);
  }
});
