import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import type { Road } from "../../sim/road/road";

/** How tall the picture is at the bike. */
const FRAME_METRES = 3.6;
const WIDEST_VIEW = 40;
const WIDEST_FALL_VIEW = 75;
const RUN_AHEAD = 2.5;
const RUN_ACROSS = 3;
const HELD_HIGH = 2.9;
/** Room around the middle of a lying bike or rider. */
const LYING_RADIUS = 1.25;

export interface Fallen {
  s: number;
  d: number;
  middle: Vector3;
}

const inView = new Vector3();

/** Points the camera at a passing bike. `aspect` is width over height of the picture. */
export function frameBike(camera: PerspectiveCamera, lens: Vector3, bike: Vector3, aspect: number): void {
  camera.position.copy(lens);
  camera.lookAt(bike);
  const halfView = (FRAME_METRES / 2 / lens.distanceTo(bike)) * Math.max(1.2 / aspect, 1);
  camera.fov = degreesFor(halfView, WIDEST_VIEW);
}

/** Points the camera so that the bike on the ground and its rider are both in the picture. */
export function frameFall(camera: PerspectiveCamera, road: Road, bike: Fallen, rider: Fallen, aspect: number): void {
  // A sign can be in the way, and riders land behind the barrier, so the photographer comes running and holds it high.
  const { x, y, z } = road.toWorld(Math.max(bike.s, rider.s) + RUN_AHEAD, bike.d - Math.sign(bike.d) * RUN_ACROSS);
  camera.position.set(x, y + HELD_HIGH, z);
  const lying = [bike.middle, rider.middle];
  const aim = new Vector3();
  for (const middle of lying) aim.add(inView.subVectors(middle, camera.position).normalize());
  camera.lookAt(aim.add(camera.position));
  camera.updateMatrixWorld();
  let halfView = 0;
  for (const middle of lying) {
    camera.worldToLocal(inView.copy(middle));
    const depth = -inView.z;
    halfView = Math.max(
      halfView, (Math.abs(inView.y) + LYING_RADIUS) / depth, (Math.abs(inView.x) + LYING_RADIUS) / depth / aspect,
    );
  }
  camera.fov = degreesFor(halfView, WIDEST_FALL_VIEW);
}

const degreesFor = (halfView: number, widest: number) => Math.min(MathUtils.radToDeg(2 * Math.atan(halfView)), widest);
