import * as THREE from "three";
import { FINISH_MARGIN, type Road } from "../sim/road/road";
import type { RouteSpec } from "../sim/road/route";
import { createPlants, type PlantKind } from "./foliage";
import { bankAt, lawnShareAt, type Terrain } from "./terrain";

const CHUNK_LENGTH = 70;

interface PlantingRule {
  kind: PlantKind;
  /** Plants per chunk on a side with that bank. */
  cliff: number;
  valley: number;
  nearest: number;
  farthest: number;
  size: readonly [number, number];
  /** Grows everywhere without it. */
  climate?: RouteSpec["climate"];
  /** The part that is left between rows of tea. */
  amongTea: number;
}

const PLANTING: readonly PlantingRule[] = [
  { kind: "grass", cliff: 210, valley: 190, nearest: 5.1, farthest: 10, size: [0.7, 1.4], amongTea: 0.35 },
  { kind: "fern", cliff: 60, valley: 45, nearest: 5.6, farthest: 13, size: [0.7, 1.5], amongTea: 0.1 },
  { kind: "bush", cliff: 95, valley: 50, nearest: 6.4, farthest: 24, size: [0.8, 2.1], amongTea: 0 },
  { kind: "tree", cliff: 13, valley: 9, nearest: 9.5, farthest: 60, size: [0.8, 1.5], amongTea: 0.15 },
  { kind: "banana", cliff: 6, valley: 6, nearest: 7.4, farthest: 18, size: [0.8, 1.4], climate: "lowland", amongTea: 0 },
  { kind: "palm", cliff: 2, valley: 4, nearest: 8, farthest: 30, size: [0.9, 1.3], climate: "lowland", amongTea: 0 },
  { kind: "pine", cliff: 16, valley: 14, nearest: 9, farthest: 55, size: [0.75, 1.35], climate: "highland", amongTea: 0.06 },
];

function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** Plants in short stretches of road, so the ones out of view are skipped. */
export function plantRoadside(road: Road, terrain: Terrain): THREE.Group {
  const planted = new THREE.Group();
  const plants = createPlants();
  const random = seededRandom(7);
  const placement = new THREE.Object3D();
  const tint = new THREE.Color();
  const { climate = "lowland" } = road.route;
  const growing = PLANTING.filter((rule) => !rule.climate || rule.climate === climate);
  for (let start = 0; start < road.length; start += CHUNK_LENGTH) {
    const isCliff = (side: number) => road.cliffShareAt(start + CHUNK_LENGTH / 2, side) > 0.5;
    for (const { kind, cliff, valley, nearest, farthest, size, amongTea } of growing) {
      const { geometry, material } = plants[kind];
      const onRight = isCliff(1) ? cliff : valley;
      const count = onRight + (isCliff(-1) ? cliff : valley);
      const chunk = new THREE.InstancedMesh(geometry, material, count);
      let placed = 0;
      for (let index = 0; index < count; index++) {
        const side = index < onRight ? 1 : -1;
        const s = Math.min(start + random() * CHUNK_LENGTH, road.length);
        const distance = nearest + (farthest - nearest) * random() ** 1.5;
        const isOnPad = road.route.stops.some((pad) => pad.side === side && Math.abs(pad.s - s) < 5.5 && distance < 14);
        const isAtGate = Math.abs(s - 28) < 1.5 || Math.abs(s - road.length + FINISH_MARGIN) < 1.5;
        if (isOnPad || (isAtGate && distance < 7)) continue;
        const tea = road.teaShareAt(s);
        if (tea > 0 && random() > 1 - tea * (1 - amongTea)) continue;
        const { x, y, z } = road.toWorld(s, side * distance);
        if (distance > 16 && terrain.distanceToRoad(x, z) < nearest) continue;
        if (lawnShareAt(road, s, side * distance) > 0.25 && (kind !== "grass" || distance > 7)) continue;
        const bank = distance < 24 ? y + bankAt(road, s, side * distance) : -Infinity;
        placement.position.set(x, Math.max(bank, terrain.heightAt(x, z)) - 0.06, z);
        placement.rotation.set((random() - 0.5) * 0.16, random() * Math.PI * 2, (random() - 0.5) * 0.16);
        placement.scale.setScalar(size[0] + (size[1] - size[0]) * random());
        placement.updateMatrix();
        chunk.setMatrixAt(placed, placement.matrix);
        chunk.setColorAt(placed, tint.setHSL(0.13 + random() * 0.09, 0.3, 0.68 + random() * 0.24));
        placed++;
      }
      chunk.count = placed;
      planted.add(chunk);
    }
  }
  return planted;
}
