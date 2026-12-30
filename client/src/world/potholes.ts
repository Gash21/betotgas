import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Road } from "../sim/road/road";
import type { Pothole } from "../sim/road/route";
import { fillPixels, noise, paintTexture, ribbon } from "./terrain";

const SIZE = 256;
/** The picture reaches past the hole, for the crumbled edge. */
const REACH = 1.35;
const EDGE_ROUGHNESS = 0.22;

const mix = THREE.MathUtils.lerp;
const smoothstep = THREE.MathUtils.smoothstep;

/** A hole seen from above: crumbs around a broken edge, a dark wall and loose stones on the bottom. */
function holeTexture(isFlooded: boolean): THREE.CanvasTexture {
  return paintTexture(SIZE, SIZE, [1, 1], (context) => {
    fillPixels(context, (u, v) => {
      const [x, y] = [(u * 2 - 1) * REACH, (v * 2 - 1) * REACH];
      const [aroundX, aroundY] = [Math.cos(Math.atan2(y, x)), Math.sin(Math.atan2(y, x))];
      const edge = 1 + (noise(aroundX * 3 + 9, aroundY * 3 + 9) - 0.5) * EDGE_ROUGHNESS * 2 + (noise(u * 22, v * 22) - 0.5) * 0.12;
      const out = Math.hypot(x, y) / edge;
      const stones = noise(u * 46, v * 46) * 0.6 + noise(u * 90, v * 90) * 0.4;
      if (out > 1) {
        const crumbs = smoothstep(stones, 0.45, 0.7) * (1 - smoothstep(out, 1, REACH - 0.1));
        return [96, 90, 82, 190 * crumbs];
      }
      const wall = smoothstep(out, 0.6, 0.88);
      const light = isFlooded ? 0.42 : mix(0.3, 0.8, stones);
      const bottom = isFlooded ? [92, 90, 84] : [98, 86, 70];
      return [...bottom.map((color) => mix(color * light, 16, wall)), 255 * (1 - smoothstep(out, 0.96, 1) * 0.3)];
    });
  });
}

function patch(road: Road, { s, d, length, width }: Pothole): THREE.BufferGeometry {
  const [halfLength, halfWidth] = [(length / 2) * REACH, (width / 2) * REACH];
  const points = [{ d: d - halfWidth, y: 0.013 }, { d: d + halfWidth, y: 0.013 }];
  return ribbon(road, points, s - halfLength, s + halfLength, halfLength / 2, {
    uv: (at, across) => [across / (halfWidth * 2), (at - s + halfLength) / (halfLength * 2)],
  });
}

/** Every pothole of the route. In the rain they are full of water. */
export function createPotholes(road: Road): THREE.Group {
  const group = new THREE.Group();
  const holes = road.route.potholes ?? [];
  const look = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 };
  const add = (isFlooded: boolean, material: THREE.MeshStandardMaterial) => {
    const patches = holes.filter(({ s }) => (road.surfaceAt(s, 0) === "wet") === isFlooded).map((hole) => patch(road, hole));
    if (patches.length === 0) return;
    material.map = holeTexture(isFlooded);
    const mesh = new THREE.Mesh(mergeGeometries(patches), material);
    mesh.receiveShadow = true;
    mesh.renderOrder = -1;
    group.add(mesh);
  };
  add(false, new THREE.MeshStandardMaterial({ ...look, roughness: 0.95 }));
  add(true, new THREE.MeshStandardMaterial({ ...look, roughness: 0.06, metalness: 0.35 }));
  return group;
}
