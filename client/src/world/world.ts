import * as THREE from "three";
import type { Models } from "../content/models";
import type { Road } from "../sim/road/road";
import { plantRoadside } from "./planting";
import { createPotholes } from "./potholes";
import { createPowerLine } from "./power-line";
import { createProps } from "./props";
import { Rain } from "./rain";
import { Sparks } from "./sparks";
import { splitLargeMeshes } from "./split";
import { Spray } from "./spray";
import { plantTea } from "./tea";
import { createRoadSurface,createTerrain, type Terrain } from "./terrain";

export interface WorldView {
  camera: THREE.Vector3;
  rearWheel: THREE.Vector3;
  lowFootrest: THREE.Vector3;
  /** From 0 to 1, as in the telemetry. */
  pegScrape: number;
  s: number;
  speed: number;
}

/** Everything beside, above and on the road, except the bikes. */
export class World {
  readonly root = new THREE.Group();
  private readonly rain = new Rain();
  private readonly spray = new Spray();
  private readonly sparks = new Sparks();
  private readonly terrain: Terrain;

  constructor(private readonly road: Road, models: Models) {
    const terrain = createTerrain(road);
    this.terrain = terrain;
    this.root.add(
      terrain.mesh, createRoadSurface(road), createPotholes(road), plantRoadside(road, terrain), createProps(road, models),
      plantTea(road, terrain), createPowerLine(road), this.rain.lines, this.spray.points, this.sparks.points,
    );
    splitLargeMeshes(this.root);
  }

  groundHeight(x: number, z: number): number {
    return this.terrain.groundAt(x, z);
  }

  update({ camera, rearWheel, lowFootrest, pegScrape, s, speed }: WorldView, seconds: number): void {
    const isWet = this.road.surfaceAt(s, 0) === "wet";
    this.spray.update(rearWheel, this.road.at(s).heading, speed, isWet, seconds);
    this.sparks.update(lowFootrest, this.road.at(s).heading, speed, pegScrape, seconds);
    this.rain.update(camera, this.road.route.wetZone, s, seconds);
  }
}
