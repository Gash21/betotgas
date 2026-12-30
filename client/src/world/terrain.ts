import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BARRIER_OFFSET, SPEED_BUMPS, TARMAC_HALF_WIDTH, WET_ZONE, type Road, type RoadPoint } from "../sim/road/road";

const GRID_SPACING = 9;
const TERRAIN_MARGIN = 170;
const ROAD_SAMPLE_SPACING = 5;
const RAIL_OFFSET = BARRIER_OFFSET + 0.35;
const RAIL_BOTTOM = 0.38;
const RAIL_TOP = 0.72;

const GRASS = new THREE.Color(0x4f5a2c);
const FOREST = new THREE.Color(0x36452a);
const TEA = new THREE.Color(0x66753a);

const PAD_HALF_LENGTH = 7;
const PAD_BLEND_LENGTH = 9;

export interface RoadsidePad {
  s: number;
  side: -1 | 1;
}

/** Height above the road for each distance from its centre: a cliff on the right, a valley on the left. */
const CLIFF: readonly (readonly [number, number])[] = [[5.8, -0.1], [7.5, 0.7], [10, 3.2], [14, 6], [19, 7.5], [25, 4.5]];
const VALLEY: readonly (readonly [number, number])[] = [[5.8, -0.1], [8, -0.9], [12, -4], [20, -9.5]];
const PAD_HEIGHT = -0.12;

const smoothstep = THREE.MathUtils.smoothstep;

export interface Terrain {
  mesh: THREE.Mesh;
  heightAt(x: number, z: number): number;
  distanceToRoad(x: number, z: number): number;
}

function padShare(pads: readonly RoadsidePad[], s: number, side: number): number {
  let share = 0;
  for (const pad of pads) {
    if (pad.side !== side) continue;
    share = Math.max(share, 1 - smoothstep(Math.abs(s - pad.s), PAD_HALF_LENGTH, PAD_HALF_LENGTH + PAD_BLEND_LENGTH));
  }
  return share;
}

/** The slope beside the road, flattened where a pad carries a building. */
export function bankHeight(pads: readonly RoadsidePad[], s: number, d: number): number {
  const side = Math.sign(d) || 1;
  const profile = side > 0 ? CLIFF : VALLEY;
  const distance = Math.abs(d);
  let height = profile.at(-1)![1];
  for (let index = 1; index < profile.length; index++) {
    const [from, fromHeight] = profile[index - 1]!;
    const [to, toHeight] = profile[index]!;
    if (distance > to) continue;
    height = THREE.MathUtils.lerp(fromHeight, toHeight, Math.max((distance - from) / (to - from), 0));
    break;
  }
  const flat = distance < 13 ? padShare(pads, s, side) : padShare(pads, s, side) * (1 - smoothstep(distance, 13, 18));
  return THREE.MathUtils.lerp(height, PAD_HEIGHT, flat);
}

function hills(x: number, z: number): number {
  return (
    16 * Math.sin(x / 71 + 1.3) * Math.cos(z / 83) +
    7 * Math.sin(x / 29 - z / 37) +
    2 * Math.sin(x / 11 + 2) * Math.sin(z / 13)
  );
}

export function createTerrain(road: Road): Terrain {
  const samples: RoadPoint[] = [];
  for (let s = 0; s <= road.length; s += ROAD_SAMPLE_SPACING) samples.push(road.at(s));

  const surfaceAt = (x: number, z: number) => {
    let nearest = Infinity;
    let weightSum = 0;
    let heightSum = 0;
    let sideSum = 0;
    for (const sample of samples) {
      const squared = (sample.x - x) ** 2 + (sample.z - z) ** 2;
      nearest = Math.min(nearest, squared);
      const weight = 1 / (squared + 4) ** 2;
      weightSum += weight;
      heightSum += weight * sample.y;
      const d = (x - sample.x) * Math.cos(sample.heading) + (z - sample.z) * Math.sin(sample.heading);
      sideSum += weight * THREE.MathUtils.clamp(d / 6, -1, 1);
    }
    const distance = Math.sqrt(nearest);
    const wild = smoothstep(distance, 20, 95);
    const cliffShare = (sideSum / weightSum + 1) / 2;
    const slope = THREE.MathUtils.lerp(
      -13 * smoothstep(distance, 9, 34) + wild * (hills(x, z) * 0.5 - 6),
      11 * smoothstep(distance, 10, 32) + wild * (hills(x, z) + 16),
      cliffShare,
    );
    return { distance, height: heightSum / weightSum - 2 + slope };
  };

  const xs = samples.map(({ x }) => x);
  const zs = samples.map(({ z }) => z);
  const left = Math.min(...xs) - TERRAIN_MARGIN;
  const back = Math.min(...zs) - TERRAIN_MARGIN;
  const columns = Math.ceil((Math.max(...xs) + TERRAIN_MARGIN - left) / GRID_SPACING) + 1;
  const rows = Math.ceil((Math.max(...zs) + TERRAIN_MARGIN - back) / GRID_SPACING) + 1;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = left + column * GRID_SPACING;
      const z = back + row * GRID_SPACING;
      const { height, distance } = surfaceAt(x, z);
      positions.push(x, height, z);
      const patch = 0.5 + 0.5 * Math.sin(x / 38) * Math.sin(z / 44);
      color.copy(GRASS).lerp(TEA, patch * 0.8).lerp(FOREST, smoothstep(distance, 45, 120));
      colors.push(color.r, color.g, color.b);
      if (row + 1 < rows && column + 1 < columns) {
        const corner = row * columns + column;
        indices.push(corner, corner + columns, corner + 1, corner + 1, corner + columns, corner + columns + 1);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return {
    mesh: new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true })),
    heightAt: (x, z) => surfaceAt(x, z).height,
    distanceToRoad: (x, z) => surfaceAt(x, z).distance,
  };
}

interface RibbonPoint {
  d: number;
  y: number;
}

function ribbon(
  road: Road, points: RibbonPoint[], from: number, to: number, spacing: number,
  extraHeight: (s: number, d: number) => number = () => 0,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const steps = Math.ceil((to - from) / spacing);
  const width = points.length;
  for (let step = 0; step <= steps; step++) {
    const s = Math.min(from + step * spacing, to);
    points.forEach(({ d, y }, index) => {
      const world = road.toWorld(s, d);
      positions.push(world.x, world.y + y + extraHeight(s, d), world.z);
      uvs.push(d / 4, s / 4);
      if (step < steps && index + 1 < width) {
        const corner = step * width + index;
        indices.push(corner, corner + 1, corner + width, corner + 1, corner + width + 1, corner + width);
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function groundTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#4a4a2a";
  context.fillRect(0, 0, 256, 256);
  for (let blade = 0; blade < 5000; blade++) {
    context.fillStyle = `hsl(${45 + Math.random() * 45} ${25 + Math.random() * 20}% ${14 + Math.random() * 22}% / 0.7)`;
    context.fillRect(Math.random() * 256, Math.random() * 256, 2, 2 + Math.random() * 7);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function asphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#8b8d90";
  context.fillRect(0, 0, 256, 256);
  for (let grain = 0; grain < 9000; grain++) {
    const shade = 95 + Math.random() * 90;
    context.fillStyle = `rgba(${shade},${shade},${shade + 3},0.45)`;
    context.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function createRoadSurface(road: Road, pads: readonly RoadsidePad[]): THREE.Group {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const strip = (center: number, width: number, y: number): RibbonPoint[] => [
    { d: center - width / 2, y },
    { d: center + width / 2, y },
  ];

  const asphalt = asphaltTexture();
  const dry = new THREE.MeshStandardMaterial({ map: asphalt, color: 0x86827c, roughness: 0.55 });
  const wet = new THREE.MeshStandardMaterial({ map: asphalt, color: 0x565452, roughness: 0.3, metalness: 0.15 });
  const verge = new THREE.MeshLambertMaterial({ map: groundTexture() });
  const paint = new THREE.MeshLambertMaterial({ color: 0xf1eee2, polygonOffset: true, polygonOffsetFactor: -2 });
  const tarmac = strip(0, TARMAC_HALF_WIDTH * 2, 0);
  add(ribbon(road, tarmac, 0, WET_ZONE.start, 2), dry);
  add(ribbon(road, tarmac, WET_ZONE.start, WET_ZONE.end, 2), wet);
  add(ribbon(road, tarmac, WET_ZONE.end, road.length, 2), dry);

  const bank = (offsets: number[]) =>
    ribbon(road, offsets.map((d) => ({ d, y: 0 })), 0, road.length, 3, (s, d) => bankHeight(pads, s, d));
  add(bank([TARMAC_HALF_WIDTH, 5.8, 7.5, 10, 14, 19, 25]), verge);
  add(bank([-20, -16, -12, -8, -5.8, -TARMAC_HALF_WIDTH]), verge);

  for (const side of [-1, 1]) {
    add(ribbon(road, strip(side * (TARMAC_HALF_WIDTH - 0.18), 0.11, 0.012), 0, road.length, 2), paint);
  }
  const dashes: THREE.BufferGeometry[] = [];
  for (let s = 0; s + 3 < road.length; s += 8) dashes.push(ribbon(road, strip(0, 0.11, 0.012), s, s + 3, 1.5));
  add(mergeGeometries(dashes), paint);

  const rail = new THREE.MeshStandardMaterial({
    color: 0xc9ced1, metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide,
  });
  for (const side of [-1, 1]) {
    const profile = [
      { d: side * RAIL_OFFSET, y: RAIL_BOTTOM },
      { d: side * (RAIL_OFFSET - 0.06), y: (RAIL_BOTTOM + RAIL_TOP) / 2 },
      { d: side * RAIL_OFFSET, y: RAIL_TOP },
    ];
    add(ribbon(road, profile, 0, road.length, 3), rail);
  }
  group.add(createRailPosts(road, rail));

  const yellow = new THREE.MeshLambertMaterial({ color: 0xf2b714 });
  const black = new THREE.MeshLambertMaterial({ color: 0x1b1c1e });
  for (const center of SPEED_BUMPS) {
    for (let stripe = 0; stripe < 8; stripe++) {
      const geometry = ribbon(road, strip(-2.8 + stripe * 0.8, 0.8, 0.014), center - 0.6, center + 0.6, 0.1);
      const position = geometry.getAttribute("position");
      for (let index = 0; index < position.count; index++) {
        const s = center - 0.6 + Math.floor(index / 2) * 0.1;
        position.setY(index, position.getY(index) + road.bumpHeight(s));
      }
      geometry.computeVertexNormals();
      add(geometry, stripe % 2 ? yellow : black);
    }
  }
  return group;
}

function createRailPosts(road: Road, material: THREE.Material): THREE.InstancedMesh {
  const spacing = 4;
  const count = Math.floor(road.length / spacing) * 2;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), material, count);
  const matrix = new THREE.Matrix4();
  for (let index = 0; index < count; index++) {
    const side = index % 2 ? 1 : -1;
    const world = road.toWorld(Math.floor(index / 2) * spacing, side * (RAIL_OFFSET + 0.08));
    posts.setMatrixAt(index, matrix.makeTranslation(world.x, world.y + 0.27, world.z));
  }
  return posts;
}
