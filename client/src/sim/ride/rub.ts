import type { Surface } from "../road/road";

/** What rubs. A `hit` happens once, and the others go on. */
export type RubKind = "tyre" | "metal" | "rail" | "cloth" | "hit";

/** One place where something rubs over the road or the barrier. The bike finds them, and the world shows what flies up. */
export interface Rub {
  kind: RubKind;
  /** In the world, in metres. */
  place: { x: number; y: number; z: number };
  surface: Surface;
  /** From 0 to 1. */
  strength: number;
  /** Radians in the world, the way it moves. */
  heading: number;
  /** Metres per second. */
  speed: number;
}
