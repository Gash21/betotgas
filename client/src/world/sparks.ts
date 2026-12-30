import type * as THREE from "three";
import { FlyingDrops } from "./flying-drops";

const SPARKS = 110;
const SPARK_SECONDS = 0.35;
const MIN_SPEED = 5;
/** The bike moves on while a spark keeps most of its speed, so it trails only a little. */
const LEFT_BEHIND = 0.3;

/** Sparks from a footrest that drags over the road in a bend. */
export class Sparks {
  private readonly sparks = new FlyingDrops(SPARKS, SPARK_SECONDS, { color: 0xff8420, size: 0.05, opacity: 1 });
  readonly points = this.sparks.points;
  private owedSparks = 0;

  constructor() {
    this.points.material.color.multiplyScalar(3);
  }

  update(footrest: THREE.Vector3, heading: number, speed: number, scrape: number, seconds: number): void {
    if (speed > MIN_SPEED) this.owedSparks += scrape * (SPARKS / SPARK_SECONDS) * seconds;
    for (; this.owedSparks >= 1; this.owedSparks--) {
      this.sparks.throwFrom(
        footrest, heading, speed * LEFT_BEHIND * (Math.random() * 2 - 1.4), (Math.random() - 0.5) * 2, 0.4 + Math.random() * 1.6,
      );
    }
    this.sparks.fall(seconds);
  }
}
