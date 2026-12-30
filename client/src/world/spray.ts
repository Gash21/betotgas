import * as THREE from "three";
import { FlyingDrops } from "./flying-drops";

const DROPS = 90;
const DROP_SECONDS = 0.55;
const MIN_SPEED = 4;

/** Water thrown up by a rear wheel on wet tarmac. */
export class Spray {
  private readonly drops = new FlyingDrops(DROPS, DROP_SECONDS, { color: 0xe9e4d8, size: 0.05, opacity: 0.55 });
  readonly points = this.drops.points;
  private readonly source = new THREE.Vector3();
  private owedDrops = 0;

  update(wheel: THREE.Vector3, heading: number, speed: number, isWet: boolean, seconds: number): void {
    if (isWet && speed > MIN_SPEED) this.owedDrops += Math.min(speed / 16, 1) * (DROPS / DROP_SECONDS) * seconds;
    this.source.copy(wheel).y += 0.05;
    for (; this.owedDrops >= 1; this.owedDrops--) {
      this.drops.throwFrom(
        this.source, heading, speed * 0.18 + Math.random(), (Math.random() - 0.5) * 1.6, 1.2 + Math.random() * 1.8,
      );
    }
    this.drops.fall(seconds);
  }
}
