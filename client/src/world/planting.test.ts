import * as THREE from "three";
import { beforeAll, expect, test, vi } from "vitest";
import { BARRIER_OFFSET, createRoad, LANE_CENTER } from "../sim/road/road";
import type { RouteSpec } from "../sim/road/route";
import { createPlants } from "./foliage";
import { plantRoadside } from "./planting";
import type { Terrain } from "./terrain";

const route = (segments: RouteSpec["segments"]): RouteSpec => ({
  id: "test", name: "Test", startHeight: 0, segments, slope: { average: 0, waves: [] },
  speedBumps: [], wetZone: { start: 0, end: 0 }, stops: [], banks: [{ start: 0, left: "valley", right: "valley" }],
});
const flat = { heightAt: () => 0, distanceToRoad: () => Infinity } as unknown as Terrain;
const straight = createRoad(route([[200, 0]]));
const triangles = (geometry: THREE.BufferGeometry) => geometry.getAttribute("position").count / 3;

/** The nearest version of every plant, with its place in the world. */
function plantsOn(road: ReturnType<typeof createRoad>) {
  const planted = plantRoadside(road, flat);
  planted.updateMatrixWorld(true);
  return (planted.children as THREE.LOD[]).flatMap((stretch) => {
    const near = stretch.levels[0]!.object as THREE.InstancedMesh;
    return Array.from({ length: near.count }, (_, index) => {
      const matrix = new THREE.Matrix4();
      near.getMatrixAt(index, matrix);
      return { geometry: near.geometry, matrix: matrix.premultiply(near.matrixWorld) };
    });
  });
}

beforeAll(() => {
  const context = new Proxy({} as Record<string, unknown>, {
    get: (_, name) => name === "getImageData"
      ? (_x: number, _y: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) })
      : () => undefined,
    set: () => true,
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
});

test("every rider sees the same plants", () => {
  const places = () => plantsOn(straight).map(({ matrix }) => matrix.elements);
  expect(places()).toEqual(places());
});

test("a distant version has the same size and less than half the triangles", () => {
  for (const [kind, { geometry, far }] of Object.entries(createPlants())) {
    if (!far) continue;
    expect(triangles(far.geometry), kind).toBeLessThan(triangles(geometry) / 2);
    const [near, distant] = [geometry, far.geometry].map((shape) =>
      new THREE.Box3().setFromBufferAttribute(shape.getAttribute("position") as THREE.BufferAttribute));
    expect(near!.max.distanceTo(distant!.max), kind).toBeLessThan(0.3);
    expect(near!.min.distanceTo(distant!.min), kind).toBeLessThan(0.3);
  }
});

test("no leaf hangs over the rail", () => {
  const point = new THREE.Vector3();
  let nearest = Infinity;
  const alongRoute = plantsOn(straight).filter(({ matrix }) => Math.abs(matrix.elements[14]! + 100) < 150);
  for (const { geometry, matrix } of alongRoute) {
    const position = geometry.getAttribute("position");
    for (let index = 0; index < position.count; index++) {
      nearest = Math.min(nearest, Math.abs(point.fromBufferAttribute(position, index).applyMatrix4(matrix).x));
    }
  }
  expect(nearest).toBeGreaterThan(BARRIER_OFFSET);
});

test.each([-24, 24])("only low plants grow where a rider looks through a bend with a radius of %i m", (radius) => {
  const bend = createRoad(route([[60, 0], [45, radius], [60, 0]]));
  const [eye, ahead] = [64, 101].map((s) => {
    const { x, z } = bend.toWorld(s, LANE_CENTER);
    return new THREE.Vector3(x, 0, z);
  });
  const view = new THREE.Line3(eye, ahead);
  const closest = new THREE.Vector3();
  for (const { geometry, matrix } of plantsOn(bend)) {
    const height = geometry.boundingBox!.max.y * matrix.getMaxScaleOnAxis();
    if (height < 1.2) continue;
    const foot = new THREE.Vector3().setFromMatrixPosition(matrix).setY(0);
    expect(view.closestPointToPoint(foot, true, closest).distanceTo(foot)).toBeGreaterThan(0.5);
  }
});

test("the ends of the route are not crowded", () => {
  const plants = plantsOn(createRoad(route([[150, 0]])));
  const between = (from: number, to: number) =>
    plants.filter(({ matrix }) => -matrix.elements[14]! > from && -matrix.elements[14]! <= to).length;
  expect(between(140, 151)).toBeLessThan(between(120, 130) * 1.5);
});

test("rows of tea leave little room for other plants", () => {
  const amongTea = createRoad({ ...straight.route, tea: [{ start: straight.start, end: straight.end }] });
  expect(plantsOn(amongTea).length).toBeLessThan(plantsOn(straight).length * 0.35);
});

test("pines grow only in the highland, and bananas and palms only in the lowland", () => {
  const heights = (climate: RouteSpec["climate"]) => {
    const road = createRoad({ ...straight.route, climate });
    return new Set(plantsOn(road).map(({ geometry }) => geometry.boundingBox!.max.y));
  };
  const { pine, banana, palm } = createPlants();
  const [pineHeight, ...lowland] = [pine, banana, palm].map(({ geometry }) => {
    geometry.computeBoundingBox();
    return geometry.boundingBox!.max.y;
  });
  expect([heights("lowland").has(pineHeight!), heights("highland").has(pineHeight!)]).toEqual([false, true]);
  for (const height of lowland) expect([heights("lowland").has(height), heights("highland").has(height)]).toEqual([true, false]);
});
