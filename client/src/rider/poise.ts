/** How the rider sits. It changes with the ride, while the hands and feet stay where they are. */
export interface Posture {
  /** 0 sits up with loose arms, 1 lies low behind the bars. */
  tuck: number;
  /** Radians the upper body is thrown forward by braking, or back by the throttle when negative. */
  sway: number;
  /** Metres the rider is off the seat after a bump. */
  lift: number;
  /** 0 to 1, how far the rider hangs back on straight arms while the front wheel is up. */
  hang: number;
  /** Radians the head is bowed to keep the road in sight over a raised front. */
  nod: number;
}

export interface RideFeel {
  speed: number;
  /** Shares from 0 to 1. */
  throttle: number;
  brake: number;
  jolt: number;
  /** Radians the front wheel is up. */
  wheelie: number;
  /** From 0 to 1 while the rider revs against the clutch, about to let it go. */
  windUp: number;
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
/** The rider loads the front before a clutch wheelie, is thrown back as it rises and forward as it lands. */
const WIND_UP_SWAY = 0.32;
const RISE_THROWS = 1.7;
const LANDING_THROWS = 1.1;
const FASTEST_RISE = 5;
/** Share of the wheelie the back leans forward again to balance, and the head bows to see the road. */
const BALANCE_SHARE = 0.1;
const NOD_SHARE = 0.55;
const HANGS_FULLY_AT = 0.45;
const HANG_SECONDS = 0.1;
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
  readonly posture: Posture = { tuck: 0, sway: 0, lift: 0, hang: 0, nod: 0 };
  private readonly sway: Swing = { value: 0, rate: 0 };
  private readonly lift: Swing = { value: 0, rate: 0 };
  private push = 0;
  private lastSpeed: number | null = null;
  private lastJolt = 0;
  private lastWheelie = 0;
  private lastRise = 0;
  private breath = 0;

  update({ speed, throttle, brake, jolt, wheelie, windUp }: RideFeel, seconds: number): void {
    if (seconds <= 0) return;
    this.followWheelie(wheelie, seconds);
    const share = inside((speed - TUCK_STARTS) / (TUCK_ENDS - TUCK_STARTS));
    const effort = (CRUISING_TUCK + (1 - CRUISING_TUCK) * inside(throttle)) * (1 - 0.6 * inside(brake));
    const wanted = share * share * (3 - 2 * share) * effort * (1 - this.posture.hang);
    const isNew = this.lastSpeed === null;
    const acceleration = isNew ? 0 : (speed - this.lastSpeed!) / seconds;
    this.lastSpeed = speed;
    if (isNew || Math.abs(acceleration) > MOVED_ACCELERATION) this.posture.tuck = wanted;
    const settling = wanted > this.posture.tuck ? TUCK_SECONDS : SIT_UP_SECONDS;
    this.posture.tuck += (wanted - this.posture.tuck) * (1 - Math.exp(-seconds / settling));

    const felt = Math.abs(acceleration) > MOVED_ACCELERATION
      ? 0 : Math.min(Math.max(acceleration, -HARDEST_ACCELERATION), HARDEST_ACCELERATION);
    this.push += (felt - this.push) * (1 - Math.exp(-seconds / PUSH_SECONDS));
    const hit = Math.max(jolt - this.lastJolt, 0);
    this.lastJolt = jolt;
    this.lift.rate += hit * JOLT_LIFT;
    this.sway.rate += hit * JOLT_SWAY;
    const wantedSway = wheelie * BALANCE_SHARE + inside(windUp) * WIND_UP_SWAY - this.push * SWAY_PER_ACCELERATION;
    const steps = Math.ceil(seconds / LONGEST_STEP);
    for (let step = 0; step < steps; step++) {
      pull(this.sway, wantedSway, SWAY_SPRING, seconds / steps);
      pull(this.lift, 0, LIFT_SPRING, seconds / steps);
    }
    this.breath += seconds * BREATHS;
    this.posture.sway = this.sway.value + Math.sin(this.breath) * BREATH * (1 - inside(speed / BREATH_HIDDEN_AT));
    this.posture.lift = Math.max(this.lift.value, 0);
  }

  private followWheelie(wheelie: number, seconds: number): void {
    const { posture } = this;
    const rise = Math.min(Math.max((wheelie - this.lastWheelie) / seconds, -FASTEST_RISE), FASTEST_RISE);
    const kick = Math.max(rise, 0) - Math.max(this.lastRise, 0);
    const hasLanded = wheelie === 0 && this.lastWheelie > 0;
    this.sway.rate -= Math.max(kick, 0) * RISE_THROWS;
    if (hasLanded) this.sway.rate += Math.max(-this.lastRise, 0) * LANDING_THROWS;
    this.lastRise = rise;
    this.lastWheelie = wheelie;
    posture.hang += (inside(wheelie / HANGS_FULLY_AT) - posture.hang) * (1 - Math.exp(-seconds / HANG_SECONDS));
    posture.nod = wheelie * NOD_SHARE;
  }
}
