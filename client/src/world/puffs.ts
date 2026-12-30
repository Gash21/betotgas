import * as THREE from "three";

const PUFF_SECONDS = 0.9;
const START_SIZE = 0.25;
const GROWS_TO = 1.2;
const RISES = 0.5;
/** Per second. Air holds dust back almost at once. */
const AIR_DRAG = 3;
const BELOW_THE_WORLD = -1000;

/** Soft clouds that grow and fade, such as tyre smoke and dust. The oldest is used again when all are in the air. */
export class Puffs {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly velocities: Float32Array;
  private readonly age: Float32Array;
  private readonly thickness: Float32Array;
  private nextPuff = 0;

  constructor(private readonly count: number) {
    this.velocities = new Float32Array(count * 3);
    this.thickness = new Float32Array(count);
    this.age = new Float32Array(count).fill(Infinity);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3).fill(BELOW_THE_WORLD), 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("puffSize", new THREE.BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute("fade", new THREE.BufferAttribute(new Float32Array(count), 1));
    const material = new THREE.PointsMaterial({ size: 1, vertexColors: true, transparent: true, depthWrite: false });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float puffSize;\nattribute float fade;\nvarying float vFade;")
        .replace("gl_PointSize = size;", "gl_PointSize = size * puffSize;\nvFade = fade;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying float vFade;")
        .replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          "vec4 diffuseColor = vec4( diffuse, opacity * vFade * smoothstep( 0.5, 0.05, length( gl_PointCoord - 0.5 ) ) );",
        );
    };
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
  }

  /** A thickness of 1 cannot be seen through. The velocity is in metres per second. */
  throwFrom({ x, y, z }: { x: number; y: number; z: number },velocity: THREE.Vector3, color: THREE.Color, thickness: number): void {
    const puff = this.nextPuff++ % this.count;
    this.attribute("position").setXYZ(puff, x, y, z);
    this.attribute("color").setXYZ(puff, color.r, color.g, color.b).needsUpdate = true;
    velocity.toArray(this.velocities, puff * 3);
    this.thickness[puff] = thickness;
    this.age[puff] = 0;
  }

  drift(seconds: number): void {
    const [position, size, fade] = [this.attribute("position"), this.attribute("puffSize"), this.attribute("fade")];
    const { velocities, age } = this;
    const slowed = Math.exp(-AIR_DRAG * seconds);
    this.points.visible = false;
    for (let puff = 0; puff < this.count; puff++) {
      if (age[puff]! >= PUFF_SECONDS) continue;
      this.points.visible = true;
      age[puff]! += seconds;
      const share = Math.min(age[puff]! / PUFF_SECONDS, 1);
      if (share === 1) {
        position.setY(puff, BELOW_THE_WORLD);
        fade.setX(puff, 0);
        continue;
      }
      for (let axis = puff * 3; axis < puff * 3 + 3; axis++) velocities[axis]! *= slowed;
      position.setXYZ(
        puff, position.getX(puff) + velocities[puff * 3]! * seconds,
        position.getY(puff) + (velocities[puff * 3 + 1]! + RISES) * seconds, position.getZ(puff) + velocities[puff * 3 + 2]! * seconds,
      );
      size.setX(puff, START_SIZE + (GROWS_TO - START_SIZE) * Math.sqrt(share));
      fade.setX(puff, this.thickness[puff]! * (1 - share) ** 1.5);
    }
    if (this.points.visible) position.needsUpdate = size.needsUpdate = fade.needsUpdate = true;
  }

  private attribute(name: string): THREE.BufferAttribute {
    return this.points.geometry.getAttribute(name) as THREE.BufferAttribute;
  }
}
