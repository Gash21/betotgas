import { LANE_CENTER, type Road } from "../road/road";
import type { RideInput, RideState } from "./bike";
import { GRAVITY } from "./crash";
import type { BikeTuning } from "./tuning";

const COMFORTABLE_CORNERING = 3.6;

export function autopilotInput(state: RideState, road: Road, tuning: BikeTuning, topSpeed = 16): RideInput {
  const lookAhead = 6 + state.speed * 0.7;
  const wantedHeading = Math.atan2(LANE_CENTER - state.d, lookAhead);
  const wantedYaw =
    road.at(state.s + state.speed * 0.3).curvature * state.speed * (1 - tuning.bendAssist) +
    (wantedHeading - state.heading) * 1.8;
  const steer = Math.atan((wantedYaw * state.speed) / GRAVITY) / tuning.maxLean;

  let wantedSpeed = topSpeed;
  for (let ahead = 0; ahead < 60; ahead += 5) {
    const bend = Math.abs(road.at(state.s + ahead).curvature);
    const bendSpeed = Math.sqrt(COMFORTABLE_CORNERING / Math.max(bend, 1e-4));
    wantedSpeed = Math.min(wantedSpeed, Math.sqrt(bendSpeed ** 2 + 2 * 2.5 * ahead));
  }
  const brake = Math.min(Math.max((state.speed - wantedSpeed - 0.5) / 4, 0), 0.6);
  return {
    throttle: state.speed < wantedSpeed ? 1 : 0, frontBrake: brake, rearBrake: brake * 0.5, steer,
    isLifting: false, isStanding: false,
  };
}
