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

const UP = new THREE.Vector3(0, 1, 0);
/** Metres above the road that a flight turns around. */
const FLIGHT_LOOK = 1;

/** Where a camera is around the bike, and how far it looks past it. */
interface Sight {
  angle: number;
  distance: number;
  height: number;
  aside: THREE.Quaternion;
}

/** Film shots of the bike, and the flight from the last one to the camera that rides along. */
export class Cinema {
  private readonly fromPosition = new THREE.Vector3();
  private readonly fromTurn = new THREE.Quaternion();
  private readonly target = new THREE.Vector3();
  private readonly from: Sight = { angle: 0, distance: 0, height: 0, aside: new THREE.Quaternion() };
  private readonly to: Sight = { angle: 0, distance: 0, height: 0, aside: new THREE.Quaternion() };
  private readonly facing = new THREE.Quaternion();
  private readonly aside = new THREE.Quaternion();
  private readonly turning = new THREE.Matrix4();
  private hasLeft = false;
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
    this.hasLeft = false;
  }

  stop(): void {
    this.flightSeconds = 0;
  }

  /** Call after the usual camera took its place for this frame. It goes around the bike, so the bike stays in the picture. */
  fly(bike: THREE.Vector3, seconds: number): void {
    if (this.flownSeconds >= this.flightSeconds) return;
    this.flownSeconds += seconds;
    if (this.camera.position.distanceTo(bike) < COCKPIT_DISTANCE) return this.stop();
    const share = ease(this.flownSeconds / this.flightSeconds);
    const { camera, from, to } = this;
    if (!this.hasLeft) {
      this.hasLeft = true;
      this.seeFrom(bike, this.fromPosition, this.fromTurn, from);
    }
    this.seeFrom(bike, camera.position, camera.quaternion, to);
    const turn = THREE.MathUtils.euclideanModulo(to.angle - from.angle + Math.PI, 2 * Math.PI) - Math.PI;
    const angle = from.angle + turn * share;
    const distance = THREE.MathUtils.lerp(from.distance, to.distance, share);
    camera.position.set(
      bike.x + Math.sin(angle) * distance,
      bike.y + THREE.MathUtils.lerp(from.height, to.height, share),
      bike.z + Math.cos(angle) * distance,
    );
    camera.position.y = Math.max(camera.position.y, this.groundHeight(camera.position.x, camera.position.z) + LOWEST_CAMERA);
    camera.quaternion.copy(this.faceBike(bike, camera.position)).multiply(this.aside.slerpQuaternions(from.aside, to.aside, share));
    this.zoomTo(THREE.MathUtils.lerp(this.fromFov, camera.fov, share));
  }

  private faceBike(bike: THREE.Vector3, position: THREE.Vector3): THREE.Quaternion {
    this.target.copy(bike).setY(bike.y + FLIGHT_LOOK);
    return this.facing.setFromRotationMatrix(this.turning.lookAt(position, this.target, UP));
  }

  private seeFrom(bike: THREE.Vector3, position: THREE.Vector3, turn: THREE.Quaternion, sight: Sight): void {
    const x = position.x - bike.x;
    const z = position.z - bike.z;
    sight.angle = Math.atan2(x, z);
    sight.distance = Math.hypot(x, z);
    sight.height = position.y - bike.y;
    sight.aside.copy(this.faceBike(bike, position)).invert().multiply(turn);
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
