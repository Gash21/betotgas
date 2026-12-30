import * as THREE from "three";
import { expect, test } from "vitest";
import type { OutfitSpec } from "../content/catalog";
import type { Models } from "../content/models";
import { bodyPlanOf } from "./body";
import { LIMBS, type JointName } from "./joints";

/** As drawn: the front is +Z, so the rider's left is +X. */
const PIVOTS: Record<string, [number, number, number]> = {
  torso: [0, 0.87, -0.32], head: [0, 1.62, -0.15],
  upper_arm: [0.2, 1.355, -0.225], lower_arm: [0.335, 1.13, -0.05], hand: [0.315, 1.095, 0.245],
  thigh: [0.09, 0.9, -0.3], shin: [0.185, 0.8, 0.09], foot: [0.165, 0.5, 0.09],
};

function piece(joints: readonly JointName[], materialName: string): THREE.Object3D {
  const scene = new THREE.Group();
  for (const name of joints) {
    const [x, y, z] = PIVOTS[name.replace(/_(left|right)$/, "")]!;
    const group = new THREE.Group();
    group.name = name;
    group.position.set(name.endsWith("right") ? -x : x, y, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ name: materialName }));
    mesh.name = `${name}_part`;
    scene.add(group.add(mesh));
  }
  return scene;
}

const limbs = (...parts: string[]) => LIMBS.filter((name) => parts.some((part) => name.startsWith(part)));

const models = {
  rider: piece(limbs("thigh", "shin", "foot"), "denim"),
  wardrobe: {
    jacket: new Map([
      ["touring", piece(["torso", ...limbs("upper_arm", "lower_arm")], "jacket")],
      ["rain", piece(["torso", ...limbs("upper_arm", "lower_arm", "thigh", "shin")], "rain")],
    ]),
    helmet: new Map([["fullface", piece(["head"], "helmet")]]),
    gloves: new Map([["touring", piece(limbs("hand"), "dark")]]),
  },
} as unknown as Models;

const outfit: OutfitSpec = {
  id: "test", name: "Test", body: "male", jacket: "touring", helmet: "fullface", gloves: "touring", colors: {},
};
const verticesOf = (layers: { geometry: THREE.BufferGeometry; material: string }[], material: string) =>
  layers.find((layer) => layer.material === material)?.geometry.getAttribute("position").count;
const BOX_VERTICES = 24;

test("riders in the same clothes share their geometry", () => {
  expect(bodyPlanOf(models, { ...outfit, id: "other", colors: { jacket: "#fff" } })).toBe(bodyPlanOf(models, outfit));
  expect(bodyPlanOf(models, { ...outfit, body: "female" })).not.toBe(bodyPlanOf(models, outfit));
});

test("the parts of a dressed rider become one layer per material", () => {
  const { limbs: layers, torso, head } = bodyPlanOf(models, outfit);
  expect(layers.map(({ material }) => material).sort()).toEqual(["dark", "denim", "jacket"]);
  expect(verticesOf(layers, "denim")).toBe(6 * BOX_VERTICES);
  expect([torso.length, head.length]).toEqual([1, 1]);
});

test("a rain suit covers the trousers but not the boots", () => {
  const { limbs: layers } = bodyPlanOf(models, { ...outfit, jacket: "rain" });
  expect(verticesOf(layers, "denim")).toBe(2 * BOX_VERTICES);
  expect(verticesOf(layers, "rain")).toBe(8 * BOX_VERTICES);
});

test("the left hand is on the rider's left", () => {
  expect(bodyPlanOf(models, outfit).rest.hand_left.x).toBeCloseTo(-0.315);
});

test("a female body has narrower shoulders and arms as long as before", () => {
  const male = bodyPlanOf(models, outfit).rest;
  const female = bodyPlanOf(models, { ...outfit, body: "female" }).rest;
  expect(female.upper_arm_right.x).toBeLessThan(male.upper_arm_right.x);
  expect(female.upper_arm_left.x).toBeCloseTo(-female.upper_arm_right.x);
  for (const [from, to] of [["upper_arm_left", "lower_arm_left"], ["lower_arm_left", "hand_left"], ["thigh_left", "shin_left"]] as const) {
    expect(female[from].distanceTo(female[to])).toBeCloseTo(male[from].distanceTo(male[to]));
  }
});

test("clothes that do not exist are named in the error", () => {
  expect(() => bodyPlanOf(models, { ...outfit, jacket: "missing" })).toThrow("no jacket called missing");
});
