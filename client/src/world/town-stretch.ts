import type { Road } from "../sim/road/road";
import type { Stretch } from "../sim/road/route";

/** Where a route runs through a town, in metres. The square lies on the left between the metres of its sides. */
export interface Town extends Stretch {
  square?: readonly Stretch[];
  /** Metre from which shops line the road. Before it the town is only houses with their gardens. */
  dense?: number;
}

// Kept here and not in the route, so the contract of a route does not change.
const TOWNS: Readonly<Record<string, Town>> = {
  // Kota Batu. The road stays in the hills long after the gate at the city limit: houses begin at 4850, shops at 6600.
  batu: { start: 4850, dense: 6600, end: Infinity, square: [{ start: 8056, end: 8180 }, { start: 8194, end: 8272 }, { start: 8292, end: 8410 }] },
};

export const townOf = (road: Road): Town | null => TOWNS[road.route.id] ?? null;

export const isInTown = (road: Road, s: number): boolean => {
  const town = townOf(road);
  return town !== null && s >= town.start && s <= town.end;
};

/** Land that something of its own stands on, so the town builds no houses there. */
const CLEAR: Readonly<Record<string, readonly (Stretch & { side: -1 | 1 })[]>> = {
  // The city hall with its front square, the petrol station and the school.
  batu: [{ start: 5945, end: 6050, side: -1 }, { start: 6605, end: 6645, side: -1 }, { start: 6650, end: 6730, side: 1 }],
};

export const isKeptClear = (road: Road, s: number, side: number): boolean =>
  CLEAR[road.route.id]?.some((area) => area.side === side && s >= area.start && s <= area.end) ?? false;

/** Where the land is open to the left, so that a rider looks down over a valley. */
const VALLEY_VIEWS: Readonly<Record<string, readonly Stretch[]>> = {
  // Songgoriti lies below the road between Payung and the way down into Batu.
  batu: [{ start: 1450, end: 3650 }],
};

export const isValleyView = (road: Road, s: number, side: number): boolean =>
  side < 0 && (VALLEY_VIEWS[road.route.id]?.some((view) => s >= view.start && s <= view.end) ?? false);
