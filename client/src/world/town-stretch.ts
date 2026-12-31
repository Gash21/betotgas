import type { Road } from "../sim/road/road";
import type { Stretch } from "../sim/road/route";

/** Where a route runs through a town, in metres. The square lies on the left between the metres of its sides. */
export interface Town extends Stretch {
  square?: readonly Stretch[];
}

// Kept here and not in the route, so the contract of a route does not change.
const TOWNS: Readonly<Record<string, Town>> = {
  // Kota Batu, from the gate at the city limit to Alun-Alun Batu.
  batu: { start: 1850, end: Infinity, square: [{ start: 8056, end: 8180 }, { start: 8194, end: 8272 }, { start: 8292, end: 8410 }] },
};

export const townOf = (road: Road): Town | null => TOWNS[road.route.id] ?? null;

export const isInTown = (road: Road, s: number): boolean => {
  const town = townOf(road);
  return town !== null && s >= town.start && s <= town.end;
};
