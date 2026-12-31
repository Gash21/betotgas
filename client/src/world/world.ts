import * as THREE from "three";
import type { Models } from "../content/models";
import type { Rub } from "../sim/ride/rub";
import type { Road } from "../sim/road/road";
import { Friction } from "./friction";
import { createGravel } from "./gravel";
import { GrillSmoke } from "./grill-smoke";
import { Paragliders } from "./paragliders";
import { plantRoadside } from "./planting";
import { createPlazas } from "./plaza";
import { createPotholes } from "./potholes";
import { createPowerLine } from "./power-line";
import { createProps } from "./props";
import { Rain } from "./rain";
import { splitLargeMeshes } from "./split";
import { Spray } from "./spray";
import { plantTea } from "./tea";
import { createSights } from "./sights";
import { createTown } from "./town";
import { createRoadSurface, createTerrain, type Terrain } from "./terrain";
import { createWater } from "./water";

export interface WorldView {
  camera: THREE.Vector3;
  rearWheel: THREE.Vector3;
  rubs: readonly Rub[];
  s: number;
  speed: number;
}

/** Everything beside, above and on the road, except the bikes. */
export class World {
  readonly root = new THREE.Group();
  private readonly rain = new Rain();
  private readonly spray = new Spray();
  private readonly friction = new Friction();
  private readonly paragliders: Paragliders;
  private readonly grillSmoke: GrillSmoke;
  private readonly terrain: Terrain;

  constructor(private readonly road: Road, models: Models) {
    const terrain = createTerrain(road);
    this.terrain = terrain;
    this.paragliders = new Paragliders(road);
    this.grillSmoke = new GrillSmoke(road);
    this.root.add(
      terrain.mesh, createRoadSurface(road), createPotholes(road), createGravel(road), plantRoadside(road, terrain), createProps(road, models),
      createPlazas(road, models), plantTea(road, terrain),createPowerLine(road), createWater(road), createTown(road, terrain), createSights(road, terrain), this.rain.lines, this.spray.points, this.friction.root,
    );
    splitLargeMeshes(this.root);
    this.root.add(this.paragliders.root, this.grillSmoke.points);
  }

  groundHeight(x: number, z: number): number {
    return this.terrain.groundAt(x, z);
  }

  update({ camera, rearWheel, rubs, s, speed }: WorldView, seconds: number): void {
    const isWet = this.road.surfaceAt(s, 0) === "wet";
    this.spray.update(rearWheel, this.road.at(s).heading, speed, isWet, seconds);
    this.friction.update(rubs, seconds);
    this.paragliders.update(seconds);
    this.grillSmoke.update(camera, seconds);
    this.rain.update(camera, this.road.route.wetZone, s, seconds);
  }
}
