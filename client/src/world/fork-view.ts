import { FORK_START } from "../sim/road/fork";
import { TARMAC_HALF_WIDTH, type Road } from "../sim/road/road";
import { stopFrontages } from "../sim/road/roadside";
import type { Stretch } from "../sim/road/route";

/*
 * The fork as a road of its own, numbered from 0, so what draws the road can draw the fork too. It is narrower,
 * so offsets from its centre line are drawn in: what lies 3.6 m out on the road lies at the edge of its tarmac.
 */

/** Metres of road on either side of a mouth where the two roads can lie in each other's way. */
const MOUTH_REACH = 180;
/** Metres beyond the tarmac that stay clear of the other road's banks. */
const CLEAR_MARGIN = 0.4;
/** How steeply a bank may rise again beyond that. */
const BANK_RISE = 0.8;

const views = new WeakMap<Road, Road | null>();

export function forkView(road: Road): Road | null {
  let view = views.get(road);
  if (view === undefined) {
    view = makeView(road);
    views.set(road, view);
  }
  return view;
}

function makeView(road: Road): Road | null {
  const { fork } = road.route;
  if (!fork) return null;
  const length = Math.floor(road.forkPlace(fork.rejoin) - FORK_START);
  const onFork = (s: number) => FORK_START + Math.min(Math.max(s, 0), length);
  const across = (s: number, d: number) => {
    const narrower = TARMAC_HALF_WIDTH - road.halfWidthAt(onFork(s));
    const distance = Math.abs(d);
    return Math.sign(d) * (distance > TARMAC_HALF_WIDTH ? distance - narrower : distance * (1 - narrower / TARMAC_HALF_WIDTH));
  };
  const stops = fork.stops ?? [];
  const openings = { left: stopFrontages({ stops }, -1), right: stopFrontages({ stops }, 1) };
  return {
    ...road,
    route: {
      ...road.route,
      id: `${road.route.id}-fork`,
      fork: undefined,
      buildings: undefined,
      water: undefined,
      landmarks: fork.landmarks,
      stops,
      potholes: fork.potholes,
      gravel: fork.gravel,
      speedBumps: [],
      wetZone: { start: 0, end: 0 },
    },
    length,
    start: 0,
    end: length,
    pads: stops,
    openings: (side) => (side > 0 ? openings.right : openings.left),
    at: (s) => road.at(FORK_START + s),
    toWorld: (s, d) => road.toWorld(onFork(s), across(s, d)),
    halfWidthAt: (s) => road.halfWidthAt(onFork(s)),
    edgeAt: (s, side) => road.edgeAt(onFork(s), side),
    surfaceAt: (s, d) => road.surfaceAt(onFork(s), d),
    bumpHeight: (s, d) => road.bumpHeight(onFork(s), d),
    cliffShareAt: (s, side) => road.cliffShareAt(onFork(s), side),
    flatShareAt: (s, side) => road.flatShareAt(onFork(s), side),
    forestShareAt: () => 0,
    teaShareAt: () => 0,
    mistAt: () => 0,
  };
}

/** What the roads of a fork must leave free for each other. */
export interface Clearance {
  /** The highest a bank may stand here, or Infinity away from the other road. */
  ceiling(x: number, z: number): number;
  /** Whether a place is on the other road or within `margin` metres of its tarmac. */
  isOnOtherRoad(x: number, z: number, margin?: number): boolean;
}

const OPEN: Clearance = { ceiling: () => Infinity, isOnOtherRoad: () => false };

function clearanceFrom(other: Road, stretches: readonly Stretch[]): Clearance {
  const points = stretches.flatMap(({ start, end }) => Array.from({ length: Math.floor(end - start) + 1 }, (_, index) => {
    const s = start + index;
    return { ...other.at(s), half: other.halfWidthAt(s) };
  }));
  const gapTo = (point: (typeof points)[number], x: number, z: number) => Math.hypot(x - point.x, z - point.z) - point.half;
  // Far from every mouth nothing is in the way, which most places are.
  const reach = 40;
  const xs = points.map((point) => point.x);
  const zs = points.map((point) => point.z);
  const [left, right, back, front] = [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...zs) - reach, Math.max(...zs) + reach];
  const isAway = (x: number, z: number) => x < left || x > right || z < back || z > front;
  return {
    ceiling: (x, z) => isAway(x, z) ? Infinity : points.reduce((lowest, point) => {
      const beyond = Math.max(gapTo(point, x, z) - CLEAR_MARGIN, 0);
      return Math.min(lowest, point.y - 0.05 + beyond * BANK_RISE);
    }, Infinity),
    isOnOtherRoad: (x, z, margin = CLEAR_MARGIN) => !isAway(x, z) && points.some((point) => gapTo(point, x, z) < margin),
  };
}

/** For drawing the road itself, with the fork in its way near both mouths. */
export function clearOfFork(road: Road): Clearance {
  const view = forkView(road);
  if (!view) return OPEN;
  return clearanceFrom(view, [{ start: 0, end: MOUTH_REACH }, { start: view.length - MOUTH_REACH, end: view.length }]);
}

/** For drawing the fork, with the road in its way near both mouths. */
export function clearOfRoad(road: Road): Clearance {
  const { fork } = road.route;
  if (!fork) return OPEN;
  return clearanceFrom(road, [fork.at, fork.rejoin].map((s) => ({ start: s - MOUTH_REACH, end: s + MOUTH_REACH })));
}
