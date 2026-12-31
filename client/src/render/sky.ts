import * as THREE from "three";
import type { RouteSpec } from "../sim/road/route";
import type { Air } from "./air";

const SKY_RADIUS = 300;
const RIDGE_SEGMENTS = 160;

const RIDGES = [
  { radius: 290, base: -40, height: 74, roughness: 1 },
  { radius: 270, base: -40, height: 52, roughness: 1.7 },
  { radius: 250, base: -50, height: 34, roughness: 2.6 },
] as const;

const MOUNTAIN_RADIUS = 296;
/** Radians from the summit to where the slope meets the horizon. */
const MOUNTAIN_REACH = 0.95;
const MOUNTAIN_SEGMENTS = 72;
const SKYLINE_SEGMENTS = 360;
/** The green that forest keeps through kilometres of air. */
const FOREST_FAR = 0x3f5a50;

const glsl = (values: THREE.Vector3 | THREE.Color) => `vec3(${values.toArray().map((value) => value.toFixed(5)).join(", ")})`;

/** Light that the sun adds to the air in a direction. The sky, the ridges and the fog share it, so they meet without a seam. */
export const sunGlowGlsl = ({ glow, glowStrength, glowSharpness, sunDirection }: Air) => `
  vec3 sunGlow(vec3 direction) {
    return ${glsl(glow)} * ${glowStrength.toFixed(3)} * pow(max(dot(direction, ${glsl(sunDirection)}), 0.0), ${glowSharpness.toFixed(1)});
  }`;

function addSunGlow({ glow, glowStrength, glowSharpness, sunDirection }: Air, color: THREE.Color, direction: THREE.Vector3): THREE.Color {
  const strength = glowStrength * Math.max(direction.dot(sunDirection), 0) ** glowSharpness;
  return color.add(glow.clone().multiplyScalar(strength));
}

const CLOUD_MAP_SIZE = 128;
/** Map widths per second for the large and the small clouds. */
const LARGE_CLOUD_SPEED = 0.003;
const SMALL_CLOUD_SPEED = 0.005;

function cloudMap(): THREE.DataTexture {
  const random = (x: number, y: number, seed: number) => {
    const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const ease = (share: number) => share * share * (3 - 2 * share);
  const { lerp } = THREE.MathUtils;
  const noise = (x: number, y: number, cells: number) => {
    const [column, row] = [Math.floor(x * cells), Math.floor(y * cells)];
    const across = ease(x * cells - column);
    const corner = (right: number, down: number) => random((column + right) % cells, (row + down) % cells, cells);
    return lerp(lerp(corner(0, 0), corner(1, 0), across), lerp(corner(0, 1), corner(1, 1), across), ease(y * cells - row));
  };
  const pixels = Uint8Array.from({ length: CLOUD_MAP_SIZE ** 2 }, (_, pixel) => {
    const [x, y] = [(pixel % CLOUD_MAP_SIZE) / CLOUD_MAP_SIZE, Math.floor(pixel / CLOUD_MAP_SIZE) / CLOUD_MAP_SIZE];
    return 255 * (0.5 * noise(x, y, 4) + 0.27 * noise(x, y, 8) + 0.15 * noise(x, y, 16) + 0.08 * noise(x, y, 32));
  });
  const map = new THREE.DataTexture(pixels, CLOUD_MAP_SIZE, CLOUD_MAP_SIZE, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function createDome(air: Air, haze: THREE.Color):THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      haze: { value: haze },
      mist: { value: 0 },
      zenith: { value: air.zenith },
      sunDirection: { value: air.sunDirection },
      hasClouds: { value: false },
      cloudMap: { value: null },
      cloudDrift: { value: new THREE.Vector2() },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 haze, zenith, sunDirection;
      uniform float mist;
      uniform bool hasClouds;
      uniform sampler2D cloudMap;
      uniform vec2 cloudDrift;
      varying vec3 direction;
      ${sunGlowGlsl(air)}
      void main() {
        vec3 view = normalize(direction);
        float facing = max(dot(view, sunDirection), 0.0);
        vec3 color = mix(haze, zenith, smoothstep(0.06, 0.6, view.y)) + sunGlow(view);
        color += vec3(1.0, 0.7, 0.35) * 0.6 * pow(facing, 90.0);
        color = mix(color, vec3(5.0, 3.6, 1.9), smoothstep(0.9985, 0.9991, facing));
        if (hasClouds) {
          vec2 place = view.xz / (max(view.y, 0.0) + 0.15);
          float thickness = 0.65 * texture2D(cloudMap, place * 0.13 + vec2(cloudDrift.x, 0.0)).r
            + 0.35 * texture2D(cloudMap, place * 0.37 + vec2(cloudDrift.y, 0.4)).r;
          float cover = smoothstep(0.46, 0.58, thickness) * smoothstep(0.05, 0.2, view.y);
          vec3 cloud = mix(${glsl(air.thinCloud)}, ${glsl(air.thickCloud)}, smoothstep(0.5, 0.68, thickness));
          color = mix(color, cloud + 0.6 * sunGlow(view), 0.85 * cover);
        }
        color = mix(color, haze, mist);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS + 20, 32, 16), material);
  dome.renderOrder = -10;
  return dome;
}

function ridgeHeight(turn: number, roughness: number): number {
  const wave = (frequency: number, shift: number) => Math.abs(Math.sin(turn * frequency * roughness + shift));
  return 0.35 + 0.35 * wave(1.5, 0.4) + 0.2 * wave(4, 1.1) + 0.12 * wave(11, 2.2) + 0.05 * wave(31, 0.7);
}

/** A silhouette that fades into the haze at its foot. `peaks` has the direction and the height of each point along the top. */
function createSilhouette(air: Air, radius: number, base: number, top: THREE.Color, peaks: readonly (readonly [number, number])[]) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  peaks.forEach(([turn, peak], segment) => {
    const x = Math.sin(turn) * radius;
    const z = Math.cos(turn) * radius;
    positions.push(x, base, z, x, 2, z, x, peak, z);
    for (const [y, color] of [[base, air.haze], [2, air.haze], [peak, top]] as const) {
      colors.push(...addSunGlow(air, color.clone(), new THREE.Vector3(x, y, z).normalize()).toArray());
    }
    if (segment === peaks.length - 1) return;
    for (const row of [0, 1]) {
      const corner = segment * 3 + row;
      indices.push(corner, corner + 1, corner + 3, corner + 1, corner + 4, corner + 3);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: false }),
  );
}

function createRidge(air: Air, index: number) {
  const { radius, base, height, roughness } = RIDGES[index]!;
  const peaks = Array.from({ length: RIDGE_SEGMENTS + 1 }, (_, segment) => {
    const seamless = Math.min(segment, RIDGE_SEGMENTS - segment) / RIDGE_SEGMENTS;
    const peak = height * air.ridgeHeight * ridgeHeight(seamless * Math.PI * 2 + index, roughness);
    return [(segment / RIDGE_SEGMENTS) * Math.PI * 2, peak] as const;
  });
  const ridge = createSilhouette(air, radius, base, new THREE.Color(air.ridges[index]), peaks);
  ridge.renderOrder = -8 + index;
  return ridge;
}

/** An old volcano: long slopes that get steeper towards a broad, uneven top. */
function createMountain(air: Air, { bearing, rise }: NonNullable<RouteSpec["mountain"]>) {
  const height = Math.tan(rise) * MOUNTAIN_RADIUS;
  const peaks = Array.from({ length: MOUNTAIN_SEGMENTS + 1 }, (_, segment) => {
    const across = (segment / MOUNTAIN_SEGMENTS) * 2 - 1;
    const slope = Math.min(1 - Math.abs(across), 0.88) / 0.88;
    const gullies = 0.022 * Math.sin(across * 23 + 1) + 0.012 * Math.sin(across * 61);
    const shoulder = 0.05 * Math.exp(-(((across - 0.16) / 0.05) ** 2));
    const share = slope ** 1.6 * (1 - 0.06 * Math.max(across, 0)) + (gullies - shoulder) * slope;
    return [Math.PI - bearing - across * MOUNTAIN_REACH, 2 + height * share] as const;
  });
  const mountain = createSilhouette(air, MOUNTAIN_RADIUS, -40, air.mountain, peaks);
  mountain.renderOrder = -9;
  return mountain;
}

/** The measured hills of a place, dark with forest, in front of the rows of haze. */
function createSkyline(air: Air, rises: NonNullable<RouteSpec["skyline"]>) {
  const peaks = Array.from({ length: SKYLINE_SEGMENTS + 1 }, (_, segment) => {
    const at = ((segment % SKYLINE_SEGMENTS) / SKYLINE_SEGMENTS) * rises.length;
    const index = Math.floor(at);
    const rise = THREE.MathUtils.lerp(rises[index]!, rises[(index + 1) % rises.length]!, at - index);
    const trees = 0.5 * Math.sin(segment * 2.1) + 0.3 * Math.sin(segment * 5.3);
    return [Math.PI - (segment / SKYLINE_SEGMENTS) * Math.PI * 2, 2 + Math.tan(rise) * MOUNTAIN_RADIUS + trees] as const;
  });
  const color = new THREE.Color(air.ridges[2]).lerp(new THREE.Color(FOREST_FAR), 0.6);
  const hills = createSilhouette(air, MOUNTAIN_RADIUS, -40, color, peaks);
  hills.renderOrder = -5;
  return hills;
}

/** Follows the camera, so the horizon never gets closer. */
export class Sky extends THREE.Group {
  private readonly dome: ReturnType<typeof createDome>;
  private readonly ridges: ReturnType<typeof createSilhouette>[];

  /** The dome reads `haze` every frame, so it can change colour. */
  constructor(air: Air, mountain?: RouteSpec["mountain"], haze = air.haze, skyline?: RouteSpec["skyline"]) {
    super();
    this.dome = createDome(air, haze);
    const far = skyline ? [createSkyline(air, skyline)] : mountain ? [createMountain(air, mountain)] : [];
    this.ridges = [...far, ...RIDGES.map((_, index) => createRidge(air, index))];
    this.add(this.dome, ...this.ridges);
    this.traverse((node) => (node.frustumCulled = false));
  }

  setClouds(hasClouds: boolean): void {
    const { uniforms } = this.dome.material;
    uniforms.hasClouds!.value = hasClouds;
    if (hasClouds) uniforms.cloudMap!.value ??= cloudMap();
  }

  /** Mist goes from 0, clear, to 1, where the mountains, the clouds and the sun are gone. */
  update(mist: number, seconds: number): void {
    const { uniforms } = this.dome.material;
    uniforms.mist!.value = mist;
    uniforms.cloudDrift!.value.set((seconds * LARGE_CLOUD_SPEED) % 1, (seconds * SMALL_CLOUD_SPEED) % 1);
    for (const { material } of this.ridges) {
      const isFading = mist > 0;
      if (material.transparent !== isFading) material.needsUpdate = true;
      material.transparent = isFading;
      material.opacity = 1 - mist;
    }
  }
}
