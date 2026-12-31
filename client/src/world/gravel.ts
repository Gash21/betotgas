import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fromMiddleOf, type Road } from "../sim/road/road";
import type { Patch } from "../sim/road/route";
import { noise, paintTexture, ribbon } from "./terrain";

const TILE_PIXELS = 512;
const TILE_METRES = 1.4;
const STONES = 1500;
const POINTS_ACROSS = 9;
const SPACING = 0.3;
const HEIGHT = 0.014;

/** Pale stones in dust, so a rider sees them against the tarmac in time. They repeat without a seam. */
function stonesTexture(): THREE.CanvasTexture {
  return paintTexture(TILE_PIXELS, TILE_PIXELS, [TILE_METRES, TILE_METRES], (context, random) => {
    context.fillStyle = "rgb(176 160 132 / 0.5)";
    context.fillRect(0, 0, TILE_PIXELS, TILE_PIXELS);
    for (let stone = 0; stone < STONES; stone++) {
      const [x, y] = [random() * TILE_PIXELS, random() * TILE_PIXELS];
      const size = 2 + random() ** 3 * 9;
      const flatness = 0.6 + random() * 0.4;
      const turn = random() * Math.PI;
      const light = 150 + random() * 105;
      for (const shiftX of [-TILE_PIXELS, 0, TILE_PIXELS]) for (const shiftY of [-TILE_PIXELS, 0, TILE_PIXELS]) {
        const draw = (offset: number, color: string) => {
          context.fillStyle = color;
          context.beginPath();
          context.ellipse(x + shiftX + offset, y + shiftY + offset, size, size * flatness, turn, 0, Math.PI * 2);
          context.fill();
        };
        draw(size * 0.35, "rgb(30 27 24 / 0.55)");
        draw(0, `rgb(${light} ${light * 0.93} ${light * 0.82})`);
      }
    }
  });
}

function patchGeometry(road: Road, patch: Patch): THREE.BufferGeometry {
  const { s, d, length, width } = patch;
  const points = Array.from({ length: POINTS_ACROSS }, (_, index) => ({ d: d + width * (index / (POINTS_ACROSS - 1) - 0.5), y: HEIGHT }));
  return ribbon(road, points, s - length / 2, s + length / 2, SPACING, {
    color: (at, across) => {
      const out = fromMiddleOf(patch, at, across) + (noise(at * 3, across * 3) - 0.5) * 0.5;
      return [1, 1, 1, 1 - THREE.MathUtils.smoothstep(out, 0.45, 1)];
    },
  });
}

/** The loose stones of the route, in one draw call. */
export function createGravel(road: Road): THREE.Group {
  const group = new THREE.Group();
  const patches = (road.route.gravel ?? []).map((patch) => patchGeometry(road, patch));
  if (patches.length === 0) return group;
  const mesh = new THREE.Mesh(mergeGeometries(patches), new THREE.MeshLambertMaterial({
    map: stonesTexture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  }));
  mesh.receiveShadow = true;
  mesh.renderOrder = -1;
  group.add(mesh);
  return group;
}
