import { PerspectiveCamera, Vector3 } from "three";
import { expect, test } from "vitest";
import { launchOf } from "../../bike/thrown";
import { BIKES, ROUTES } from "../../content/catalog";
import { startingState, step } from "../../sim/ride/bike";
import { fallDown, type Fall } from "../../sim/ride/crash";
import { BODY_POINTS, Ragdoll, type BodyPoint, type Vector } from "../../sim/ride/ragdoll";
import { createRoad } from "../../sim/road/road";
import { frameFall } from "./framing";
import { spotsOn } from "./spots";

const PHOTO_SECONDS_LEFT = 1.5;
const FALLS: Fall[] = ["front", "rear", "highside", "flip"];
const { tuning } = BIKES.get("matic");
const HANDS_OFF = { throttle: 0, frontBrake: 0, rearBrake: 0, steer: 0, isLifting: false, isStanding: false };

/** Metres to the right, up and ahead of the bike. */
const HALF: [string, Vector][] = [
  ["shoulder", [0.17, 1.355, -0.2]], ["elbow", [0.3, 1.13, 0]], ["hand", [0.3, 1.095, 0.25]],
  ["hip", [0.09, 0.9, -0.3]], ["knee", [0.18, 0.8, 0.09]], ["foot", [0.17, 0.5, 0.09]],
];
const SEATED = Object.fromEntries([
  ["pelvis", [0, 0.87, -0.32]], ["waist", [0, 1.11, -0.28]], ["neck", [0, 1.62, -0.15]], ["crown", [0, 1.74, -0.13]],
  ...HALF.flatMap(([name, [x, y, z]]) => [[`${name}_left`, [-x, y, z]], [`${name}_right`, [x, y, z]]]),
]) as Record<BodyPoint, Vector>;

const cases = ROUTES.all.flatMap((route) => [30, 50, 70].map((kmh) => ({ route, kmh })));

test.each(cases)("the rider and the bike are both in the picture on $route.id at $kmh km/h", ({ route, kmh }) => {
  const road = createRoad(route);
  const falls = spotsOn(road).flatMap(({ shotAt }, index) =>
    FALLS.map((fall, other) => ({ shotAt, fall, lean: (index + other) % 2 ? 0.5 : -0.5 })));
  for (const { shotAt, fall, lean } of falls) {
    let ride = fallDown({ ...startingState(shotAt - 25), speed: kmh / 3.6, lean }, fall);
    const { heading } = road.at(ride.s);
    const { x, y, z } = road.toWorld(ride.s, ride.d);
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    const start = Object.fromEntries(BODY_POINTS.map((name) => {
      const [right, up, ahead] = SEATED[name];
      const across = right * Math.cos(lean) + up * Math.sin(lean);
      const above = up * Math.cos(lean) - right * Math.sin(lean) + 0.05;
      return [name, [x + across * cos + ahead * sin, y + above, z + across * sin - ahead * cos]];
    })) as Record<BodyPoint, Vector>;
    const body = new Ragdoll(start, launchOf({ ...ride, isFallen: true }, road), ride.s);
    while (ride.crashSecondsLeft > PHOTO_SECONDS_LEFT) {
      for (let tick = 0; tick < 2; tick++) ride = step(ride, HANDS_OFF, road, tuning);
      body.advance(road, 1 / 60);
    }

    const lying = road.toWorld(ride.s, ride.d);
    const bike = new Vector3(lying.x, lying.y + 0.5, lying.z);
    const points = BODY_POINTS.map((name) => new Vector3(...body.point(name)));
    for (const aspect of [3 / 2, 4 / 5]) {
      const camera = new PerspectiveCamera(40, aspect, 0.5, 340);
      frameFall(camera, road, { ...ride, middle: bike }, { ...body.place, middle: new Vector3(...body.point("pelvis")) }, aspect);
      camera.updateProjectionMatrix();
      const isInside = (point: Vector3) => {
        const { x, y, z } = point.clone().project(camera);
        return Math.abs(x) < 1 && Math.abs(y) < 1 && z < 1;
      };
      const label = `${fall} at ${shotAt}, lean ${lean}, ${aspect}`;
      expect(isInside(bike), `bike, ${label}`).toBe(true);
      expect(points.filter(isInside).length, `rider, ${label}`).toBe(points.length);
    }
  }
}, 30_000);
