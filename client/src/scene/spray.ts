import * as THREE from "three";

const DROPS = 90;
const DROP_SECONDS = 0.55;
const MIN_SPEED = 4;

/** Water thrown up by a rear wheel on wet tarmac. */
export class Spray {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly velocities = Array.from({ length: DROPS }, () => new THREE.Vector3());
  private readonly secondsLeft = new Float32Array(DROPS);
  private nextDrop = 0;
  private owedDrops = 0;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 3).fill(-1000), 3));
    this.points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xe9e4d8, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.points.frustumCulled = false;
  }

  update(wheel: THREE.Vector3, heading: number, speed: number, isWet: boolean, seconds: number): void {
    const position = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    if (isWet && speed > MIN_SPEED) this.owedDrops += Math.min(speed / 16, 1) * (DROPS / DROP_SECONDS) * seconds;
    for (; this.owedDrops >= 1; this.owedDrops--) {
      const drop = this.nextDrop++ % DROPS;
      const back = speed * 0.18 + Math.random();
      const side = (Math.random() - 0.5) * 1.6;
      position.setXYZ(drop, wheel.x, wheel.y + 0.05, wheel.z);
      this.velocities[drop]!.set(
        -Math.sin(heading) * back + Math.cos(heading) * side,
        1.2 + Math.random() * 1.8,
        Math.cos(heading) * back + Math.sin(heading) * side,
      );
      this.secondsLeft[drop] = DROP_SECONDS;
    }
    for (let drop = 0; drop < DROPS; drop++) {
      if (this.secondsLeft[drop]! <= 0) continue;
      this.secondsLeft[drop]! -= seconds;
      if (this.secondsLeft[drop]! <= 0) {
        position.setY(drop, -1000);
        continue;
      }
      const velocity = this.velocities[drop]!;
      velocity.y -= 9.8 * seconds;
      position.setXYZ(
        drop, position.getX(drop) + velocity.x * seconds,
        position.getY(drop) + velocity.y * seconds, position.getZ(drop) + velocity.z * seconds,
      );
    }
    position.needsUpdate = true;
  }
}
