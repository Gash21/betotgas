import { BARRIER_OFFSET, type Road } from "../road/road";
import { GRAVITY, type Fall } from "./crash";

/** Kilograms and the radius of the flesh around each joint. */
const BODY = {
  pelvis: { mass: 14, radius: 0.12 },
  neck: { mass: 7, radius: 0.09 },
  crown: { mass: 6, radius: 0.14 },
  shoulder_left: { mass: 8, radius: 0.1 },
  elbow_left: { mass: 2.5, radius: 0.05 },
  hand_left: { mass: 1.2, radius: 0.045 },
  shoulder_right: { mass: 8, radius: 0.1 },
  elbow_right: { mass: 2.5, radius: 0.05 },
  hand_right: { mass: 1.2, radius: 0.045 },
  hip_left: { mass: 8, radius: 0.1 },
  knee_left: { mass: 6, radius: 0.065 },
  foot_left: { mass: 3, radius: 0.08 },
  hip_right: { mass: 8, radius: 0.1 },
  knee_right: { mass: 6, radius: 0.065 },
  foot_right: { mass: 3, radius: 0.08 },
} as const;
export type BodyPoint = keyof typeof BODY;
export const BODY_POINTS = Object.keys(BODY) as BodyPoint[];
export type Vector = [x: number, y: number, z: number];

const at = (name: BodyPoint) => BODY_POINTS.indexOf(name);
const TORSO: BodyPoint[] = ["pelvis", "neck", "shoulder_left", "shoulder_right", "hip_left", "hip_right"];
const SIDES = ["left", "right"] as const;
/** Each limb end with the joint it hangs from. */
const HANGS_FROM = [
  ["crown", "neck"],
  ...SIDES.flatMap((side) => [
    [`elbow_${side}`, `shoulder_${side}`], [`hand_${side}`, `elbow_${side}`],
    [`knee_${side}`, `hip_${side}`], [`foot_${side}`, `knee_${side}`],
  ] as [BodyPoint, BodyPoint][]),
] as [BodyPoint, BodyPoint][];

const STEP = 1 / 240;
const ITERATIONS = 8;
/** Estimates. Riding clothes on tarmac, and a body along the rail. */
const GROUND_FRICTION = 0.6;
/** Boots and gloves skid, and limp limbs carry little weight. */
const LIMB_FRICTION = 0.35;
const LIMBS_SLIDE = new Set(BODY_POINTS.flatMap((name, point) => (/^(elbow|hand|knee|foot)/.test(name) ? [point] : [])));
const BODY_MASS = Object.values(BODY).reduce((sum, { mass }) => sum + mass, 0);
/** Per second. */
const CONTACT_DAMPING = 10;
const RAIL_FRICTION = 0.4;
const RAIL_GAP = 0.3;
/** Per second. Muscles keep a limb from swinging like a rope. */
const MUSCLE_DAMPING = 5;
const TIGHTEST_ELBOW = 0.45;
const TIGHTEST_KNEE = 0.5;
const NECK_GIVES = 0.12;
const KNEES_APART = 0.16;
const LEG_BACK = 0.25;
const LEG_UP = 0.6;
const ARM_ACROSS = 0.4;
const BIKE_PUSH = 0.25;
const BIKE_PUSH_SECONDS = 0.4;

interface Link { a: number; b: number; shortest: number; longest: number }

/** The bike on the ground, as a rounded bar that the body cannot lie inside. */
export interface Obstacle { from: Vector; to: Vector; radius: number }

/** The bike at the moment it goes down, in the world. */
export interface Launch {
  /** Metres per second. */
  velocity: Vector;
  /** Unit vector to the right of the way it moves. */
  right: Vector;
  lean: number;
  /** Friends do not say what put them down. */
  fall?: Fall | null;
}

/** Extra metres per second. `tip` is added per metre above the hips, so the body starts to turn over. */
const KICK: Record<Fall, { up: number; sideways: number; forward: number; tipForward: number; tipSideways: number }> = {
  front: { up: 0, sideways: 0.3, forward: 0, tipForward: 0, tipSideways: 0.6 },
  rear: { up: 0, sideways: 0.3, forward: 0, tipForward: 0, tipSideways: 0.6 },
  highside: { up: 2, sideways: 1.4, forward: 0.3, tipForward: 0.2, tipSideways: 0.9 },
  flip: { up: 0.2, sideways: 0.2, forward: -1.5, tipForward: -1, tipSideways: 0 },
  barrier: { up: 0.6, sideways: 0, forward: 1.5, tipForward: 1.6, tipSideways: 0 },
};

/** A limp body made of weights on rods. It falls, slides and folds by itself, and only feeds the picture. */
export class Ragdoll {
  readonly positions: Float64Array;
  private readonly before: Float64Array;
  private readonly links: Link[] = [];
  private readonly thigh: number;
  private readonly upperArm: number;
  private readonly frame = {
    origin: [0, 0, 0] as Vector, right: [0, 0, 0] as Vector, up: [0, 0, 0] as Vector, forward: [0, 0, 0] as Vector,
  };
  /** How far the bike moves in one step. */
  private readonly bikeStep: Vector = [0, 0, 0];
  private readonly launchStep: Vector;
  private bikeMiddle: Vector | null = null;
  private isTouching = false;
  private leftover = 0;
  private age = 0;

  constructor(start: Record<BodyPoint, Vector>, { velocity, right, lean, fall }: Launch, private s: number) {
    this.positions = Float64Array.from(BODY_POINTS.flatMap((name) => start[name]));
    this.before = new Float64Array(this.positions.length);
    this.launchStep = velocity.map((speed) => speed * STEP) as Vector;
    const kick = KICK[fall ?? "front"];
    const side = (lean < 0 ? -1 : 1) * (fall === "highside" ? -1 : 1);
    const speed = Math.hypot(...velocity);
    const ahead: Vector = [right[2], 0, -right[0]];
    const hips = start.pelvis[1];
    BODY_POINTS.forEach((name, index) => {
      const above = start[name][1] - hips;
      const sideways = side * (kick.sideways + kick.tipSideways * above);
      const forward = Math.max(kick.forward + kick.tipForward * above, -speed);
      for (let axis = 0; axis < 3; axis++) {
        const launched = velocity[axis]! + right[axis]! * sideways + ahead[axis]! * forward + (axis === 1 ? kick.up : 0);
        this.before[index * 3 + axis] = this.positions[index * 3 + axis]! - launched * STEP;
      }
    });

    for (const [index, a] of TORSO.entries()) for (const b of TORSO.slice(index + 1)) this.link(a, b);
    for (const [end, joint] of HANGS_FROM) this.link(end, joint);
    for (const shoulder of ["shoulder_left", "shoulder_right"] as const) this.link("crown", shoulder, 1 - NECK_GIVES, 1 + NECK_GIVES);
    this.link("crown", "pelvis", 1 - NECK_GIVES, 1 + NECK_GIVES);
    this.upperArm = this.distance(at("shoulder_left"), at("elbow_left"));
    this.thigh = this.distance(at("hip_left"), at("knee_left"));
    const forearm = this.distance(at("elbow_left"), at("hand_left"));
    const shin = this.distance(at("knee_left"), at("foot_left"));
    for (const side of SIDES) {
      this.links.push(
        { a: at(`shoulder_${side}`), b: at(`hand_${side}`), shortest: (this.upperArm + forearm) * TIGHTEST_ELBOW, longest: Infinity },
        { a: at(`hip_${side}`), b: at(`foot_${side}`), shortest: (this.thigh + shin) * TIGHTEST_KNEE, longest: Infinity },
      );
    }
    for (const joint of ["knee", "foot"] as const) {
      this.links.push({ a: at(`${joint}_left`), b: at(`${joint}_right`), shortest: KNEES_APART, longest: Infinity });
    }
  }

  point(name: BodyPoint): Vector {
    const index = at(name) * 3;
    return [this.positions[index]!, this.positions[index + 1]!, this.positions[index + 2]!];
  }

  advance(road: Road, seconds: number, bike?: Obstacle): void {
    if (bike) this.followBike(bike, seconds);
    this.leftover += seconds;
    while (this.leftover >= STEP) {
      this.leftover -= STEP;
      this.age += STEP;
      this.step(road, bike);
    }
  }

  private step(road: Road, bike?: Obstacle): void {
    const { positions, before } = this;
    this.followRoad(road);
    for (const [end, joint] of HANGS_FROM) this.calm(at(end) * 3, at(joint) * 3);
    this.soakUpTurning();
    for (let index = 0; index < positions.length; index++) {
      const moved = positions[index]! - before[index]!;
      before[index] = positions[index]!;
      positions[index] = positions[index]! + moved - (index % 3 === 1 ? GRAVITY * STEP * STEP : 0);
    }
    for (let round = 0; round < ITERATIONS; round++) {
      for (const link of this.links) this.holdLink(link);
      this.holdJoints();
      if (bike) this.pushOffBike(bike);
      for (let point = 0; point < BODY_POINTS.length; point++) this.touchRoad(point);
    }
  }

  /** The road beside the body, seen as flat over the length of one body. */
  private followRoad(road: Road): void {
    const { origin, right, up, forward } = this.frame;
    const place = () => {
      const { x, y, z, heading, grade } = road.at(this.s);
      const flat = 1 / Math.hypot(1, grade);
      const steep = grade * flat;
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      origin[0] = x; origin[1] = y; origin[2] = z;
      right[0] = cos; right[1] = 0; right[2] = sin;
      forward[0] = sin * flat; forward[1] = steep; forward[2] = -cos * flat;
      up[0] = -sin * steep; up[1] = flat; up[2] = cos * steep;
    };
    place();
    const across = this.along(right, 0);
    this.s += this.along(forward, 0) / Math.max(1 - across * road.at(this.s).curvature, 0.2);
    this.s = Math.min(Math.max(this.s, 0), road.length - 1);
    place();
  }

  /** How far a point is from the middle of the road in one direction. */
  private along(direction: Vector, index: number): number {
    const { origin } = this.frame;
    const { positions } = this;
    return (positions[index]! - origin[0]) * direction[0] + (positions[index + 1]! - origin[1]) * direction[1] +
      (positions[index + 2]! - origin[2]) * direction[2];
  }

  private calm(end: number, joint: number): void {
    const { positions, before } = this;
    for (let axis = 0; axis < 3; axis++) {
      const relative = positions[end + axis]! - before[end + axis]! - (positions[joint + axis]! - before[joint + axis]!);
      before[end + axis] = before[end + axis]! + relative * MUSCLE_DAMPING * STEP;
    }
  }

  /** Flesh and clothes soak up the turning of a body that touches the road, so it slides instead of cartwheeling. */
  private soakUpTurning(): void {
    const { positions, before } = this;
    const calmed = this.isTouching ? CONTACT_DAMPING * STEP : 0;
    this.isTouching = false;
    if (calmed === 0) return;
    for (let axis = 0; axis < 3; axis++) {
      let middle = 0;
      BODY_POINTS.forEach((name, point) => (middle += (positions[point * 3 + axis]! - before[point * 3 + axis]!) * BODY[name].mass));
      middle /= BODY_MASS;
      for (let index = axis; index < positions.length; index += 3) {
        before[index] = before[index]! + (positions[index]! - before[index]! - middle) * calmed;
      }
    }
  }

  private touchRoad(point: number): void {
    const { radius } = BODY[BODY_POINTS[point]!];
    const { up, right } = this.frame;
    const sunk = radius - this.along(up, point * 3);
    if (sunk > 0) {
      this.isTouching = true;
      this.pushOut(point * 3, up, 1, sunk, LIMBS_SLIDE.has(point) ? LIMB_FRICTION : GROUND_FRICTION);
    }
    const across = this.along(right, point * 3);
    const past = Math.abs(across) + radius - BARRIER_OFFSET - RAIL_GAP;
    if (past > 0) this.pushOut(point * 3, right, -Math.sign(across), past, RAIL_FRICTION);
  }

  /** Moves a point out of a surface. The deeper it was pressed in, the more the surface holds it back. */
  private pushOut(index: number, normal: Vector, sign: number, depth: number, friction: number): void {
    const { positions, before } = this;
    const moved: Vector = [0, 0, 0];
    let intoSurface = 0;
    for (let axis = 0; axis < 3; axis++) {
      moved[axis] = positions[index + axis]! - before[index + axis]!;
      intoSurface += moved[axis]! * normal[axis]!;
    }
    for (let axis = 0; axis < 3; axis++) moved[axis] = moved[axis]! - normal[axis]! * intoSurface;
    const slid = Math.hypot(...moved);
    const held = slid > 0 ? Math.min((friction * depth) / slid, 1) : 0;
    for (let axis = 0; axis < 3; axis++) {
      positions[index + axis] = positions[index + axis]! + normal[axis]! * sign * depth - moved[axis]! * held;
    }
  }

  private pushOffBike({ from, to, radius }: Obstacle): void {
    const { positions, before, bikeStep } = this;
    const push = BIKE_PUSH * Math.min(this.age / BIKE_PUSH_SECONDS, 1);
    const bar: Vector = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const length = bar[0] ** 2 + bar[1] ** 2 + bar[2] ** 2;
    BODY_POINTS.forEach((name, point) => {
      const index = point * 3;
      const away: Vector = [positions[index]! - from[0], positions[index + 1]! - from[1], positions[index + 2]! - from[2]];
      const share = Math.min(Math.max((away[0] * bar[0] + away[1] * bar[1] + away[2] * bar[2]) / length, 0), 1);
      for (let axis = 0; axis < 3; axis++) away[axis] = away[axis]! - bar[axis]! * share;
      const gap = Math.hypot(...away);
      const reach = radius + BODY[name].radius;
      if (gap >= reach || gap < 1e-6) return;
      let parting = 0;
      for (let axis = 0; axis < 3; axis++) {
        away[axis] = away[axis]! / gap;
        parting += (positions[index + axis]! - before[index + axis]! - bikeStep[axis]!) * away[axis]!;
      }
      // Both places move, so the push adds no speed, and only the speed into the bike is taken away.
      for (let axis = 0; axis < 3; axis++) {
        const shift = away[axis]! * (reach - gap) * push;
        positions[index + axis] = positions[index + axis]! + shift;
        before[index + axis] = before[index + axis]! + shift + away[axis]! * Math.min(parting, 0) * push;
      }
    });
  }

  private followBike({ from, to }: Obstacle, seconds: number): void {
    const { bikeStep, bikeMiddle } = this;
    for (let axis = 0; axis < 3; axis++) {
      const middle = (from[axis]! + to[axis]!) / 2;
      bikeStep[axis] = bikeMiddle && seconds > 0 ? ((middle - bikeMiddle[axis]!) / seconds) * STEP : this.launchStep[axis]!;
    }
    this.bikeMiddle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
  }

  private link(a: BodyPoint, b: BodyPoint, shortest = 1, longest = 1): void {
    const length = this.distance(at(a), at(b));
    this.links.push({ a: at(a), b: at(b), shortest: length * shortest, longest: length * longest });
  }

  private distance(a: number, b: number): number {
    const { positions } = this;
    return Math.hypot(
      positions[b * 3]! - positions[a * 3]!, positions[b * 3 + 1]! - positions[a * 3 + 1]!, positions[b * 3 + 2]! - positions[a * 3 + 2]!,
    );
  }

  private holdLink({ a, b, shortest, longest }: Link): void {
    const length = this.distance(a, b);
    const wanted = Math.min(Math.max(length, shortest), longest);
    if (wanted === length || length < 1e-6) return;
    const { positions } = this;
    const stretch = (length - wanted) / length;
    for (let axis = 0; axis < 3; axis++) {
      const shift = (positions[b * 3 + axis]! - positions[a * 3 + axis]!) * stretch;
      this.share(a, b, axis, shift);
    }
  }

  /** Moves two points towards each other, the lighter one more. */
  private share(a: number, b: number, axis: number, shift: number): void {
    const [heavyA, heavyB] = [BODY[BODY_POINTS[a]!].mass, BODY[BODY_POINTS[b]!].mass];
    const { positions } = this;
    positions[a * 3 + axis] = positions[a * 3 + axis]! + (shift * heavyB) / (heavyA + heavyB);
    positions[b * 3 + axis] = positions[b * 3 + axis]! - (shift * heavyA) / (heavyA + heavyB);
  }

  /** Knees and elbows bend one way only, and hips and shoulders stop where a body does. */
  private holdJoints(): void {
    const up = this.unitBetween(at("pelvis"), at("neck"));
    const right = this.unitBetween(at("shoulder_left"), at("shoulder_right"));
    const front: Vector = [
      up[1] * right[2] - up[2] * right[1], up[2] * right[0] - up[0] * right[2], up[0] * right[1] - up[1] * right[0],
    ];
    for (const side of SIDES) {
      const outward = side === "left" ? -1 : 1;
      this.bendTowards(at(`hip_${side}`), at(`knee_${side}`), at(`foot_${side}`), front, 1);
      this.bendTowards(at(`shoulder_${side}`), at(`elbow_${side}`), at(`hand_${side}`), front, -1);
      this.keepAhead(at(`hip_${side}`), at(`knee_${side}`), front, 1, -LEG_BACK * this.thigh);
      this.keepAhead(at(`hip_${side}`), at(`knee_${side}`), up, -1, -LEG_UP * this.thigh);
      this.keepAhead(at(`shoulder_${side}`), at(`elbow_${side}`), right, outward, -ARM_ACROSS * this.upperArm);
    }
  }

  private unitBetween(a: number, b: number): Vector {
    const { positions } = this;
    const length = this.distance(a, b) || 1;
    return [0, 1, 2].map((axis) => (positions[b * 3 + axis]! - positions[a * 3 + axis]!) / length) as Vector;
  }

  /** Keeps `b` at least `least` metres from `a` in a direction. */
  private keepAhead(a: number, b: number, direction: Vector, sign: number, least: number): void {
    const { positions } = this;
    let ahead = 0;
    for (let axis = 0; axis < 3; axis++) ahead += (positions[b * 3 + axis]! - positions[a * 3 + axis]!) * direction[axis]! * sign;
    if (ahead >= least) return;
    for (let axis = 0; axis < 3; axis++) this.share(a, b, axis, (ahead - least) * direction[axis]! * sign);
  }

  private bendTowards(start: number, middle: number, end: number, direction: Vector, sign: number): void {
    const { positions } = this;
    let bent = 0;
    for (let axis = 0; axis < 3; axis++) {
      const straight = (positions[start * 3 + axis]! + positions[end * 3 + axis]!) / 2;
      bent += (positions[middle * 3 + axis]! - straight) * direction[axis]! * sign;
    }
    if (bent >= 0) return;
    for (let axis = 0; axis < 3; axis++) {
      const shift = (bent * direction[axis]! * sign) / 2;
      positions[middle * 3 + axis] = positions[middle * 3 + axis]! - shift;
      positions[start * 3 + axis] = positions[start * 3 + axis]! + shift / 2;
      positions[end * 3 + axis] = positions[end * 3 + axis]! + shift / 2;
    }
  }
}
