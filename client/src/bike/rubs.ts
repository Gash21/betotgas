import * as THREE from "three";
import type { BikeFit } from "../content/catalog";
import type { Rub, RubKind } from "../sim/ride/rub";
import type { Telemetry } from "../sim/ride/telemetry";
import type { Road } from "../sim/road/road";
import type { Thrown } from "./thrown";

const FOOTREST_REACH = 0.06;
/** Slip below this is only heard. */
const SMOKES_FROM_SLIP = 0.12;
const HIT_FROM_JOLT = 0.2;
const HARD_SLIDE_SPEED = 11;
/** A hip or shoulder this close to the road rubs on it. */
const TOUCHES_BELOW = 0.3;
const ABOVE_ROAD = 0.04;
const HALF_BAR_WIDTH = 0.36;
const RAIL_MIDDLE = 0.55;

const share = (value: number) => Math.min(Math.max(value, 0), 1);

interface RubbingPose {
  s: number;
  d: number;
  heading: number;
  lean: number;
}

/** Finds where the bike and its rider rub over the road or the barrier. */
export class Rubs {
  private joltBefore = { front: 0, rear: 0 };

  constructor(
    private readonly root: THREE.Object3D, private readonly leaning: THREE.Object3D, private readonly fit: BikeFit,
    private readonly halfWheelbase: number, private readonly thrown: Thrown,
  ) {}

  /** Call once a frame, after the bike has moved. */
  read(pose: RubbingPose, telemetry: Telemetry, road: Road): Rub[] {
    const { surface, speed, isDown } = telemetry;
    const heading = road.at(pose.s).heading + pose.heading;
    const rubs: Rub[] = [];
    const add = (kind: RubKind, place: THREE.Vector3, strength: number) => rubs.push({ kind, place, surface, strength, heading, speed });

    const lowSide = pose.lean < 0 ? -1 : 1;
    const { rightFootrest: footrest, rightGrip: grip } = this.fit;
    if (isDown) {
      const strength = share(speed / HARD_SLIDE_SPEED);
      add("metal", this.onRoad(lowSide * (footrest[0] + FOOTREST_REACH), footrest[1], footrest[2]), strength);
      add("metal", this.onRoad(lowSide * grip[0], grip[1], grip[2]), strength * 0.6);
      const rider = this.thrown.sliding;
      if (rider && rider.height < TOUCHES_BELOW) {
        const { s, d } = rider.place;
        rubs.push({
          kind: "cloth", place: rider.hips, surface: road.surfaceAt(s, d), heading: rider.heading, speed: rider.speed,
          strength: share(rider.speed / HARD_SLIDE_SPEED),
        });
      }
    } else {
      add("metal", this.onRoad(lowSide * (footrest[0] + FOOTREST_REACH), footrest[1], footrest[2]), telemetry.pegScrape);
      for (const [end, slip, jolt] of [["front", telemetry.frontSlip, telemetry.frontJolt], ["rear", telemetry.rearSlip, telemetry.rearJolt]] as const) {
        const wheel = this.root.localToWorld(new THREE.Vector3(0, ABOVE_ROAD, end === "front" ? -this.halfWheelbase : this.halfWheelbase));
        add("tyre", wheel, share((slip - SMOKES_FROM_SLIP) / (1 - SMOKES_FROM_SLIP)));
        const isNewHit = jolt > HIT_FROM_JOLT && jolt > this.joltBefore[end];
        add("hit", wheel, isNewHit ? jolt : 0);
        this.joltBefore[end] = jolt;
      }
      const side = pose.d < 0 ? -1 : 1;
      add("rail", this.root.localToWorld(new THREE.Vector3(side * HALF_BAR_WIDTH, RAIL_MIDDLE, 0)), telemetry.barrierScrape);
    }
    return rubs.filter(({ strength }) => strength > 0);
  }

  /** The place on the road below a part of the leaning bike. */
  private onRoad(x: number, y: number, z: number): THREE.Vector3 {
    const place = this.leaning.localToWorld(new THREE.Vector3(x, y, z));
    place.y = this.root.position.y + ABOVE_ROAD;
    return place;
  }
}
