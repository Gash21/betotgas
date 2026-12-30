import { Gestures, type Gesture } from "./gestures";

/** How the rider sits. It changes with the ride, while the hands and feet stay where they are. */
export interface Posture {
  /** 0 sits up with loose arms, 1 lies low behind the bars. */
  tuck: number;
  /** Radians the upper body is thrown forward by braking, or back by the throttle when negative. */
  sway: number;
  /** Metres the rider is off the seat after a bump. */
  lift: number;
  /** What the rider does at a standstill. Left out, the hands and feet stay on the bike. */
  gesture?: Gesture;
}

export interface RideFeel {
  speed: number;
  /** Shares from 0 to 1. */
  throttle: number;
  brake: number;
  jolt: number;
}

const TUCK_STARTS = 11;
const TUCK_ENDS = 25;
const CRUISING_TUCK = 0.7;
const TUCK_SECONDS = 0.9;
const SIT_UP_SECONDS = 0.35;
const SWAY_PER_ACCELERATION = 0.013;
const HARDEST_ACCELERATION = 9;
/** A bigger change of speed than this is a new place on the road and not a push. */
const MOVED_ACCELERATION = 40;
const PUSH_SECONDS = 0.12;
const SWAY_SPRING = { stiffness: 80, damping: 8 };
const LIFT_SPRING = { stiffness: 260, damping: 13 };
const JOLT_LIFT = 0.6;
const JOLT_SWAY = 0.9;
const LONGEST_STEP = 1 / 60;
const BREATH = 0.012;
const BREATHS = 1.7;
const BREATH_HIDDEN_AT = 8;

const inside = (value: number) => Math.min(Math.max(value, 0), 1);

interface Swing {
  value: number;
  rate: number;
}

function pull(swing: Swing, target: number, { stiffness, damping }: { stiffness: number; damping: number }, seconds: number): void {
  swing.rate += ((target - swing.value) * stiffness - swing.rate * damping) * seconds;
  swing.value += swing.rate * seconds;
}

/** Makes the body follow the ride with some delay, like a loose body does. */
export class Poise {
  private readonly gestures = new Gestures();
  readonly posture: Posture = { tuck: 0, sway: 0, lift: 0, gesture: this.gestures.shown };
  private readonly sway: Swing = { value: 0, rate: 0 };
  private readonly lift: Swing = { value: 0, rate: 0 };
  private push = 0;
  private lastSpeed: number | null = null;
  private lastJolt = 0;
  private breath = 0;

  update({ speed, throttle, brake, jolt }: RideFeel, seconds: number): void {
    if (seconds <= 0) return;
    const share = inside((speed - TUCK_STARTS) / (TUCK_ENDS - TUCK_STARTS));
    const effort = (CRUISING_TUCK + (1 - CRUISING_TUCK) * inside(throttle)) * (1 - 0.6 * inside(brake));
    const wanted = share * share * (3 - 2 * share) * effort;
    const isNew = this.lastSpeed === null;
    const acceleration = isNew ? 0 : (speed - this.lastSpeed!) / seconds;
    this.lastSpeed = speed;
    const isMoved = isNew || Math.abs(acceleration) > MOVED_ACCELERATION;
    this.gestures.update({ speed, throttle, brake }, seconds, isMoved);
    if (isMoved) this.posture.tuck = wanted;
    const settling = wanted > this.posture.tuck ? TUCK_SECONDS : SIT_UP_SECONDS;
    this.posture.tuck += (wanted - this.posture.tuck) * (1 - Math.exp(-seconds / settling));

    const felt = isMoved ? 0 : Math.min(Math.max(acceleration, -HARDEST_ACCELERATION), HARDEST_ACCELERATION);
    this.push += (felt - this.push) * (1 - Math.exp(-seconds / PUSH_SECONDS));
    const hit = Math.max(jolt - this.lastJolt, 0);
    this.lastJolt = jolt;
    this.lift.rate += hit * JOLT_LIFT;
    this.sway.rate += hit * JOLT_SWAY;
    const steps = Math.ceil(seconds / LONGEST_STEP);
    for (let step = 0; step < steps; step++) {
      pull(this.sway, -this.push * SWAY_PER_ACCELERATION, SWAY_SPRING, seconds / steps);
      pull(this.lift, 0, LIFT_SPRING, seconds / steps);
    }
    this.breath += seconds * BREATHS;
    this.posture.sway = this.sway.value + Math.sin(this.breath) * BREATH * (1 - inside(speed / BREATH_HIDDEN_AT));
    this.posture.lift = Math.max(this.lift.value, 0);
  }
}
