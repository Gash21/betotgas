import * as THREE from "three";

const BELOW_THE_WORLD = -1000;

interface Look {
  color: number;
  size: number;
  opacity: number;
}

/** A fixed number of small things thrown into the air. The oldest is thrown again when all are in use. */
export class FlyingDrops {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly velocities: THREE.Vector3[];
  private readonly secondsLeft: Float32Array;
  private nextDrop = 0;

  constructor(private readonly count: number, private readonly lifeSeconds: number, look: Look) {
    this.velocities = Array.from({ length: count }, () => new THREE.Vector3());
    this.secondsLeft = new Float32Array(count);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3).fill(BELOW_THE_WORLD), 3));
    const material = new THREE.PointsMaterial({ ...look, transparent: true, depthWrite: false });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        "vec4 diffuseColor = vec4( diffuse, opacity * smoothstep( 0.5, 0.3, length( gl_PointCoord - 0.5 ) ) );",
      );
    };
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
  }

  /** Throws one drop back and to the side of something that moves along the heading. */
  throwFrom({ x, y, z }: { x: number; y: number; z: number },heading: number, back: number, side: number, up: number): void {
    const drop = this.nextDrop++ % this.count;
    this.positions.setXYZ(drop, x, y, z);
    this.velocities[drop]!.set(
      -Math.sin(heading) * back + Math.cos(heading) * side, up, Math.cos(heading) * back + Math.sin(heading) * side,
    );
    this.secondsLeft[drop] = this.lifeSeconds;
  }

  fall(seconds: number): void {
    const { positions } = this;
    this.points.visible = false;
    for (let drop = 0; drop < this.count; drop++) {
      if (this.secondsLeft[drop]! <= 0) continue;
      this.points.visible = true;
      this.secondsLeft[drop]! -= seconds;
      if (this.secondsLeft[drop]! <= 0) {
        positions.setY(drop, BELOW_THE_WORLD);
        continue;
      }
      const velocity = this.velocities[drop]!;
      velocity.y -= 9.8 * seconds;
      positions.setXYZ(
        drop, positions.getX(drop) + velocity.x * seconds,
        positions.getY(drop) + velocity.y * seconds, positions.getZ(drop) + velocity.z * seconds,
      );
    }
    if (this.points.visible) positions.needsUpdate = true;
  }

  private get positions(): THREE.BufferAttribute {
    return this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
  }
}
