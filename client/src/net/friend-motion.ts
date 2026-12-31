import { RideFlag, type NetworkRideState } from "./codec";

const MAX_PREDICTION_MS = 700;
const MAX_SIDEWAYS_PREDICTION_MS = 350;
const ERROR_BLEND_MS = 160;
const JUMP_DISTANCE = 16;

const MAX_FRIEND_SPEED = 60;
const MAX_FRIEND_OFFSET = 6;
const MAX_FRIEND_ANGLE = 1.6;

export type FriendPose = Omit<NetworkRideState, "sequence">;

const clampMagnitude = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit);

export function isNewerSequence(sequence: number, previous: number): boolean {
  const ahead = (sequence - previous) & 0xffff;
  return ahead > 0 && ahead < 0x8000;
}

/** Predicts one friend's ride between snapshots. Times are in milliseconds. */
export class FriendMotion {
  private latest: NetworkRideState;
  private receivedAt: number;
  private error = { s: 0, d: 0, heading: 0, lean: 0 };

  constructor(state: NetworkRideState, now: number, private readonly roadLength: number) {
    this.latest = this.withinLimits(state);
    this.receivedAt = now;
  }

  receive(state: NetworkRideState, now: number): void {
    if (!isNewerSequence(state.sequence, this.latest.sequence)) return;
    const shown = this.poseAt(now);
    this.latest = this.withinLimits(state);
    this.receivedAt = now;
    const isJump = Math.abs(shown.s - this.latest.s) > JUMP_DISTANCE;
    this.error = isJump
      ? { s: 0, d: 0, heading: 0, lean: 0 }
      : {
          s: shown.s - this.latest.s,
          d: shown.d - this.latest.d,
          heading: shown.heading - this.latest.heading,
          lean: shown.lean - this.latest.lean,
        };
  }

  poseAt(now: number): FriendPose {
    const { latest, error } = this;
    const age = Math.max(now - this.receivedAt, 0);
    const ahead = Math.min(age, MAX_PREDICTION_MS) / 1000;
    const sidewaysAhead = Math.min(age, MAX_SIDEWAYS_PREDICTION_MS) / 1000;
    const errorLeft = Math.exp(-age / ERROR_BLEND_MS);
    const s = latest.s + latest.speed * Math.cos(latest.heading) * ahead + error.s * errorLeft;
    const d = latest.d + latest.speed * Math.sin(latest.heading) * sidewaysAhead + error.d * errorLeft;
    const { wheelie, steer, gesture, engine } = latest;
    const isLost = age > MAX_PREDICTION_MS;
    return {
      wheelie, steer, gesture, engine,
      // A phone that lost its connection while honking would honk until the server lets go of it.
      flags: isLost ? latest.flags & ~RideFlag.horn : latest.flags,
      // A fork has places far past the end of the road.
      s: Math.max(Math.min(s, latest.flags & RideFlag.fork ? Infinity : this.roadLength), 0),
      d: clampMagnitude(d, MAX_FRIEND_OFFSET),
      heading: latest.heading + error.heading * errorLeft,
      lean: latest.lean + error.lean * errorLeft,
      speed: isLost ? 0 : latest.speed,
    };
  }

  private withinLimits(state: NetworkRideState): NetworkRideState {
    return {
      ...state,
      s: state.flags & RideFlag.fork ? state.s : Math.min(state.s, this.roadLength),
      d: clampMagnitude(state.d, MAX_FRIEND_OFFSET),
      heading: clampMagnitude(state.heading, MAX_FRIEND_ANGLE),
      lean: clampMagnitude(state.lean, MAX_FRIEND_ANGLE),
      speed: Math.min(state.speed, MAX_FRIEND_SPEED),
    };
  }
}
