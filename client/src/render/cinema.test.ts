import * as THREE from "three";
import { expect, test } from "vitest";
import { Cinema } from "./cinema";

const FRAME = 1 / 60;

/** Leaves a film shot at `angle` while the bike pulls away, and returns where the bike is in each picture. */
function flyFrom(angle: number, aspect: number, aside: number) {
  const camera = new THREE.PerspectiveCamera(60, aspect);
  const cinema = new Cinema(camera, () => 0);
  const bike = new THREE.Vector3(3, 0, 5);
  cinema.circle(bike, 0, { angle, distance: 5, height: 1, look: 1, fov: 45 });
  cinema.moveBike(aside, 0);
  cinema.startFlight(0.6);
  const seen: THREE.Vector3[] = [];
  for (let time = 0; time < 0.7; time += FRAME) {
    bike.z -= 4 * time * FRAME;
    camera.position.set(bike.x, 2.2, bike.z + 5.5);
    camera.lookAt(bike.x, 1.2, bike.z - 4);
    camera.fov = 62;
    cinema.fly(bike, FRAME);
    camera.updateMatrixWorld();
    seen.push(new THREE.Vector3(bike.x, 1, bike.z).project(camera));
  }
  return { camera, bike, seen };
}

test.each([0.3, 0.6, 1.75, 2.7])("the bike stays in the picture on the flight from a shot at %f radians", (angle) => {
  for (const [aspect, aside] of [[2.16, 0.3], [0.5, 0]] as const) {
    const { camera, bike, seen } = flyFrom(angle, aspect, aside);
    for (const { x, y, z } of seen) {
      expect(x).toBeGreaterThan(-0.1);
      expect(x).toBeLessThan(aside + 0.1);
      expect(Math.abs(y)).toBeLessThan(0.8);
      expect(z).toBeLessThan(1);
    }
    expect(camera.position.distanceTo(new THREE.Vector3(bike.x, 2.2, bike.z + 5.5))).toBeLessThan(0.001);
  }
});
