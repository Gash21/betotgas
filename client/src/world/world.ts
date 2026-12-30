import * as THREE from "three";
import type { Models } from "../content/models";
import type { Road } from "../sim/road/road";
import { plantRoadside } from "./planting";
import { createPowerLine } from "./power-line";
import { createProps } from "./props";
import { Rain } from "./rain";
import { Spray } from "./spray";
import { createRoadSurface, createTerrain } from "./terrain";

export interface WorldView {
  camera: THREE.Vector3;
  rearWheel: THREE.Vector3;
  s: number;
  speed: number;
}

/** Everything beside, above and on the road, except the bikes. */
export class World {
  readonly root = new THREE.Group();
  private readonly rain = new Rain();
  private readonly spray = new Spray();

  constructor(private readonly road: Road, models: Models) {
    const terrain = createTerrain(road);
    this.root.add(
      terrain.mesh, createRoadSurface(road), plantRoadside(road, terrain), createProps(road, models),
      createPowerLine(road), this.rain.lines, this.spray.points,
    );
  }

  update({ camera, rearWheel, s, speed }: WorldView, seconds: number): void {
    const isWet = this.road.surfaceAt(s, 0) === "wet";
    this.spray.update(rearWheel, this.road.at(s).heading, speed, isWet, seconds);
    this.rain.update(camera, this.road.route.wetZone, s, seconds);
  }
}
