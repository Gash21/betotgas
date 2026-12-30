import * as THREE from "three";
import { expect, test } from "vitest";
import type { Rub } from "../sim/ride/rub";
import { Friction, whatFlies } from "./friction";
import { Puffs } from "./puffs";

const FAR_BELOW = -500;
const flying = (points: THREE.Object3D) => {
  const position = (points as THREE.Points).geometry.getAttribute("position");
  return Array.from({ length: position.count }, (_, index) => position.getY(index)).filter((y) => y > FAR_BELOW).length;
};
const sliding: Rub = { kind: "metal", place: new THREE.Vector3(3, 1, 4), surface: "dry", strength: 1, heading: 0, speed: 12 };
const thrownBy = (rub: Partial<Rub>, frames = 20) => {
  const friction = new Friction();
  for (let frame = 0; frame < frames; frame++) friction.update([{ ...sliding, ...rub }], 1 / 60);
  const [sparks, dirt, water, puffs] = friction.root.children.map(flying);
  return { sparks, dirt, water, puffs };
};

test("only metal makes sparks, and never on grass", () => {
  expect(whatFlies("metal", "dry").sparks).toBeGreaterThan(whatFlies("metal", "wet").sparks!);
  for (const kind of ["tyre", "cloth", "hit"] as const) expect(whatFlies(kind, "dry").sparks).toBeUndefined();
  expect(whatFlies("metal", "verge").sparks).toBeUndefined();
  expect(whatFlies("rail", "verge").sparks).toBeGreaterThan(0);
});

test("a wet road splashes instead of smoking", () => {
  expect(whatFlies("tyre", "dry").cloud).toBe("smoke");
  for (const kind of ["tyre", "metal", "cloth", "hit"] as const) {
    expect(whatFlies(kind, "wet").water).toBeGreaterThan(0);
    expect(whatFlies(kind, "wet").cloud).toBe("mist");
  }
});

test("a bike sliding on tarmac throws sparks and dust", () => {
  const { sparks, dirt, water, puffs } = thrownBy({});
  expect(sparks).toBeGreaterThan(30);
  expect(puffs).toBeGreaterThan(0);
  expect([dirt, water]).toEqual([0, 0]);
});

test("nothing flies once it stops", () => {
  expect(thrownBy({ speed: 0.5 })).toEqual({ sparks: 0, dirt: 0, water: 0, puffs: 0 });
  expect(thrownBy({ strength: 0 })).toEqual({ sparks: 0, dirt: 0, water: 0, puffs: 0 });
});

test("only what is in the air is drawn", () => {
  const friction = new Friction();
  const drawn = () => friction.root.children.map(({ visible }) => visible);
  friction.update([], 1 / 60);
  expect(drawn()).toEqual([false, false, false, false]);
  for (let frame = 0; frame < 20; frame++) friction.update([sliding], 1 / 60);
  expect(drawn()).toEqual([true, false, false, true]);
  for (let frame = 0; frame < 60; frame++) friction.update([], 1 / 60);
  expect(drawn()).toEqual([false, false, false, false]);
});

test("a puff grows, fades and is gone within a second", () => {
  const puffs = new Puffs(4);
  puffs.throwFrom(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Color(1, 1, 1), 0.5);
  const read = (name: string) => puffs.points.geometry.getAttribute(name).getX(0);
  puffs.drift(0.1);
  const [size, fade] = [read("puffSize"), read("fade")];
  puffs.drift(0.4);
  expect(read("puffSize")).toBeGreaterThan(size);
  expect(read("fade")).toBeLessThan(fade);
  puffs.drift(0.5);
  expect(flying(puffs.points)).toBe(0);
});
