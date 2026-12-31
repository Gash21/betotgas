import * as THREE from "three";
import type { Rub, RubKind } from "../sim/ride/rub";
import type { Surface } from "../sim/road/road";
import { FlyingDrops } from "./flying-drops";
import { Puffs } from "./puffs";

/** How many fly up each second at full strength, or all at once for a hit. */
interface Flying { sparks?: number; dirt?: number; water?: number; puffs?: number; cloud?: keyof typeof CLOUDS }

const CLOUDS = {
  smoke: { color: new THREE.Color(0xe4e1db), thickness: 0.6 },
  dust: { color: new THREE.Color(0xc9bba3), thickness: 0.55 },
  soil: { color: new THREE.Color(0x9a7b57), thickness: 0.65 },
  mist: { color: new THREE.Color(0xe8ecee), thickness: 0.35 },
};

const RAIL: Flying = { sparks: 260 };
const FLIES: Record<RubKind, Record<Surface, Flying>> = {
  tyre: {
    dry: { puffs: 34, cloud: "smoke" },
    wet: { water: 110, puffs: 16, cloud: "mist" },
    gravel: { dirt: 80, puffs: 26, cloud: "dust" },
    verge: { dirt: 90, puffs: 22, cloud: "soil" },
  },
  metal: {
    dry: { sparks: 200, puffs: 16, cloud: "dust" },
    wet: { sparks: 50, water: 90, puffs: 8, cloud: "mist" },
    gravel: { sparks: 90, dirt: 90, puffs: 20, cloud: "dust" },
    verge: { dirt: 110, puffs: 20, cloud: "soil" },
  },
  rail: { dry: RAIL, wet: RAIL, gravel: RAIL, verge: RAIL },
  cloth: {
    dry: { puffs: 18, cloud: "dust" },
    wet: { water: 80, puffs: 8, cloud: "mist" },
    gravel: { dirt: 50, puffs: 20, cloud: "dust" },
    verge: { dirt: 60, puffs: 16, cloud: "soil" },
  },
  hit: {
    dry: { dirt: 22, puffs: 7, cloud: "dust" },
    wet: { water: 45, puffs: 3, cloud: "mist" },
    gravel: { dirt: 28, puffs: 8, cloud: "dust" },
    verge: { dirt: 18, puffs: 4, cloud: "soil" },
  },
};
export const whatFlies = (kind: RubKind, surface: Surface): Flying => FLIES[kind][surface];

const MIN_SPEED = 1.5;
/** Seconds in one frame are few, so the leftover share of a particle is left to chance. */
const countFor = (rate: number) => Math.floor(rate + Math.random());
const spread = (most: number) => (Math.random() - 0.5) * 2 * most;

/** Sparks, dirt, water, dust and smoke from everything that rubs. */
export class Friction {
  readonly root = new THREE.Group();
  private readonly sparks = new FlyingDrops(170, 0.4, { color: 0xff8420, size: 0.045, opacity: 1 });
  private readonly dirt = new FlyingDrops(90, 0.6, { color: 0x4a3a28, size: 0.055, opacity: 1 });
  private readonly water = new FlyingDrops(90, 0.5, { color: 0xe9e4d8, size: 0.05, opacity: 0.6 });
  private readonly puffs = new Puffs(60);
  private readonly velocity = new THREE.Vector3();

  constructor() {
    this.sparks.points.material.color.multiplyScalar(3);
    this.root.add(this.sparks.points, this.dirt.points, this.water.points, this.puffs.points);
  }

  update(rubs: readonly Rub[], seconds: number): void {
    for (const rub of rubs) if (rub.strength > 0 && rub.speed > MIN_SPEED) this.throwFrom(rub, seconds);
    for (const drops of [this.sparks, this.dirt, this.water]) drops.fall(seconds);
    this.puffs.drift(seconds);
  }

  private throwFrom({ kind, place, surface, strength, heading, speed }: Rub, seconds: number): void {
    const { sparks = 0, dirt = 0, water = 0, puffs = 0, cloud = "dust" } = whatFlies(kind, surface);
    const amount = strength * (kind === "hit" ? 1 : seconds);
    for (let count = countFor(sparks * amount); count > 0; count--) {
      this.sparks.throwFrom(place, heading, -speed * (0.35 + Math.random() * 0.6), spread(1.8), 0.3 + Math.random() * 1.9);
    }
    for (const [drops, rate] of [[this.dirt, dirt], [this.water, water]] as const) {
      for (let count = countFor(rate * amount); count > 0; count--) {
        drops.throwFrom(place, heading, -speed * Math.random() * 0.4, spread(1.6), 0.8 + Math.random() * 2);
      }
    }
    const { color, thickness } = CLOUDS[cloud];
    for (let count = countFor(puffs * amount); count > 0; count--) {
      const ahead = speed * (0.3 + Math.random() * 0.4);
      this.velocity.set(Math.sin(heading) * ahead + spread(0.6), 0.2 + Math.random() * 0.5, -Math.cos(heading) * ahead + spread(0.6));
      this.puffs.throwFrom(place, this.velocity, color, thickness * (0.5 + 0.5 * strength));
    }
  }
}
