import * as THREE from "three";

export const HAZE = new THREE.Color(0xcfc3b0);
export const SUN_DIRECTION = new THREE.Vector3(-0.22, 0.3, -1).normalize();

const SKY_RADIUS = 300;
const RIDGE_SEGMENTS = 160;

const RIDGES = [
  { radius: 290, base: -40, height: 74, roughness: 1, color: 0xb9ae9f },
  { radius: 270, base: -40, height: 52, roughness: 1.7, color: 0xa59d8e },
  { radius: 250, base: -50, height: 34, roughness: 2.6, color: 0x908b7c },
] as const;

function createDome(haze: THREE.Color): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      haze: { value: haze },
      mist: { value: 0 },
      zenith: { value: new THREE.Color(0x8fa3ae) },
      glow: { value: new THREE.Color(0xfff0d2) },
      sunDirection: { value: SUN_DIRECTION },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 haze, zenith, glow, sunDirection;
      uniform float mist;
      varying vec3 direction;
      void main() {
        vec3 view = normalize(direction);
        float facing = max(dot(view, sunDirection), 0.0);
        vec3 color = mix(haze, zenith, smoothstep(0.08, 0.75, view.y));
        color += glow * (0.34 * pow(facing, 10.0) + 0.3 * pow(facing, 90.0));
        color = mix(color, vec3(1.6, 1.5, 1.3), smoothstep(0.9985, 0.9991, facing));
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

function createRidge({ radius, base, height, roughness, color }: (typeof RIDGES)[number], index: number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const top = new THREE.Color(color);
  for (let segment = 0; segment <= RIDGE_SEGMENTS; segment++) {
    const turn = (segment / RIDGE_SEGMENTS) * Math.PI * 2;
    const x = Math.sin(turn) * radius;
    const z = Math.cos(turn) * radius;
    const seamless = Math.min(segment, RIDGE_SEGMENTS - segment) / RIDGE_SEGMENTS;
    const peak = height * ridgeHeight(seamless * Math.PI * 2 + index, roughness);
    positions.push(x, base, z, x, 2, z, x, peak, z);
    colors.push(...HAZE.toArray(), ...HAZE.toArray(), ...top.toArray());
    if (segment === RIDGE_SEGMENTS) continue;
    for (const row of [0, 1]) {
      const corner = segment * 3 + row;
      indices.push(corner, corner + 1, corner + 3, corner + 1, corner + 4, corner + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const ridge = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthWrite: false }),
  );
  ridge.renderOrder = -9 + index;
  return ridge;
}

/** Follows the camera, so the horizon never gets closer. */
export class Sky extends THREE.Group {
  private readonly dome: ReturnType<typeof createDome>;
  private readonly ridges = RIDGES.map(createRidge);

  /** The dome reads `haze` every frame, so it can change colour. */
  constructor(haze = HAZE) {
    super();
    this.dome = createDome(haze);
    this.add(this.dome, ...this.ridges);
    this.traverse((node) => (node.frustumCulled = false));
  }

  /** From 0, clear, to 1, where the mountains and the sun are gone. */
  setMist(mist: number): void {
    this.dome.material.uniforms.mist!.value = mist;
    for (const { material } of this.ridges) {
      const isFading = mist > 0;
      if (material.transparent !== isFading) material.needsUpdate = true;
      material.transparent = isFading;
      material.opacity = 1 - mist;
    }
  }
}
