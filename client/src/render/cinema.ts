import * as THREE from "three";

const LOWEST_CAMERA = 0.35;
/** A camera this close to the bike is the rider's own view, which a flight would enter through the helmet. */
const COCKPIT_DISTANCE = 1.7;

/** A camera place around the bike. */
export interface Around {
  /** Radians from the front of the bike, positive to its right. */
  angle: number;
  distance: number;
  height: number;
  /** Metres above the road that the camera looks at. */
  look: number;
  fov: number;
}

export const ease = (share: number) => {
  const inside = Math.min(Math.max(share, 0), 1);
  return inside * inside * (3 - 2 * inside);
};

export function between(from: Around, to: Around, share: number): Around {
  const at = ease(share);
  const mix = (name: keyof Around) => from[name] + (to[name] - from[name]) * at;
  return { angle: mix("angle"), distance: mix("distance"), height: mix("height"), look: mix("look"), fov: mix("fov") };
}

/** Film shots of the bike, and the flight from the last one to the camera that rides along. */
export class Cinema {
  private readonly fromPosition = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  private readonly target = new THREE.Vector3();
  private fromFov = 0;
  private flightSeconds = 0;
  private flownSeconds = 0;

  constructor(
    private readonly camera: THREE.PerspectiveCamera, private readonly groundHeight: (x: number, z: number) => number,
  ) {}

  circle(bike: THREE.Vector3, heading: number, { angle, distance, height, look, fov }: Around): void {
    const towards = heading + angle;
    this.camera.position.set(
      bike.x + Math.sin(towards) * distance, bike.y + height, bike.z - Math.cos(towards) * distance,
    );
    this.lookAt(bike, look, fov);
  }

  /** A camera that somebody left beside the road. */
  watchFrom(place: { x: number; y: number; z: number }, height: number, bike: THREE.Vector3, look: number, fov: number): void {
    this.camera.position.set(place.x, place.y + height, place.z);
    this.lookAt(bike, look, fov);
  }

  /** Call when the shots end. From then on `fly` moves the picture to the usual camera. */
  startFlight(seconds: number): void {
    this.fromPosition.copy(this.camera.position);
    this.fromTurn.copy(this.camera.quaternion);
    this.fromFov = this.camera.fov;
    this.flightSeconds = seconds;
    this.flownSeconds = 0;
  }

  stop(): void {
    this.flightSeconds = 0;
  }

  /** Call after the usual camera took its place for this frame. */
  fly(bike: THREE.Vector3, seconds: number): void {
    if (this.flownSeconds >= this.flightSeconds) return;
    this.flownSeconds += seconds;
    if (this.camera.position.distanceTo(bike) < COCKPIT_DISTANCE) return this.stop();
    const share = ease(this.flownSeconds / this.flightSeconds);
    this.camera.position.lerpVectors(this.fromPosition, this.camera.position, share);
    this.camera.quaternion.slerpQuaternions(this.fromTurn, this.camera.quaternion, share);
    this.zoomTo(THREE.MathUtils.lerp(this.fromFov, this.camera.fov, share));
  }

  /** Moves the bike in the picture, where 1 is the right or the upper edge. */
  moveBike(right: number, up: number): void {
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.camera.rotateY(Math.atan(right * halfHeight * this.camera.aspect));
    this.camera.rotateX(-Math.atan(up * halfHeight));
  }

  private lookAt(bike: THREE.Vector3, look: number, fov: number): void {
    const { position } = this.camera;
    position.y = Math.max(position.y, this.groundHeight(position.x, position.z) + LOWEST_CAMERA);
    this.camera.lookAt(this.target.copy(bike).setY(bike.y + look));
    this.zoomTo(this.camera.aspect < 1 ? fov + 18 : fov);
  }

  private zoomTo(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
